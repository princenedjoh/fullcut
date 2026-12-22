import { spawn } from "node:child_process"
import { createWriteStream } from "node:fs"
import { chmod, mkdir, open, rename, rm, stat } from "node:fs/promises"
import { delimiter, dirname, join } from "node:path"
import { Readable, Transform } from "node:stream"
import { pipeline } from "node:stream/promises"
import { createGunzip } from "node:zlib"
import { binDir, type InstallProgress } from "./ytdlp.js"

/**
 * ffmpeg joins video and sound and repacks files. FullCut keeps its own copy in
 * ~/.fullcut/bin (fetched on first need, like yt-dlp) so nobody has to install it.
 */

const exe = process.platform === "win32" ? ".exe" : ""
export const managedFfmpegPath = () => join(binDir(), `ffmpeg${exe}`)

/** Builds from github.com/eugeneware/ffmpeg-static (the same ones the desktop app bundles). */
const FFMPEG_RELEASE = "b6.1.1"

export function ffmpegAssetName(platform: NodeJS.Platform = process.platform, arch: string = process.arch): string {
    const os = platform === "win32" ? "win32" : platform === "darwin" ? "darwin" : platform === "linux" ? "linux" : null
    const cpu = arch === "arm64" ? "arm64" : arch === "x64" ? "x64" : null
    if (!os || !cpu || (os === "win32" && cpu !== "x64")) throw new Error(`No ffmpeg build for ${platform}/${arch}. Install ffmpeg yourself and set FULLCUT_FFMPEG to its path.`)
    return `ffmpeg-${os}-${cpu}.gz`
}

const isFile = async (p: string) => {
    try {
        return (await stat(p)).isFile()
    } catch {
        return false
    }
}

/** Where ffmpeg is: $FULLCUT_FFMPEG, then our own copy, then one on PATH. Null if none. */
export async function findFfmpeg(): Promise<string | null> {
    if (process.env.FULLCUT_FFMPEG && (await isFile(process.env.FULLCUT_FFMPEG))) return process.env.FULLCUT_FFMPEG
    if (await isFile(managedFfmpegPath())) return managedFfmpegPath()
    for (const dir of (process.env.PATH || "").split(delimiter)) {
        if (dir && (await isFile(join(dir, `ffmpeg${exe}`)))) return join(dir, `ffmpeg${exe}`)
    }
    return null
}

/** Download ffmpeg into ~/.fullcut/bin. */
export async function installFfmpeg(opts: { onProgress?: (p: InstallProgress) => void; signal?: AbortSignal } = {}): Promise<string> {
    const url = `https://github.com/eugeneware/ffmpeg-static/releases/download/${FFMPEG_RELEASE}/${ffmpegAssetName()}`
    const res = await fetch(url, { signal: opts.signal, redirect: "follow" })
    if (!res.ok || !res.body) throw new Error(`Couldn't download ffmpeg (GitHub answered ${res.status}).`)
    const total = Number(res.headers.get("content-length")) || null
    await mkdir(binDir(), { recursive: true })
    const target = managedFfmpegPath()
    const tmp = `${target}.download`
    let received = 0
    const counter = new Transform({
        transform(chunk: Buffer, _enc, done) {
            received += chunk.length
            opts.onProgress?.({ received, total })
            done(null, chunk)
        },
    })
    await pipeline(Readable.fromWeb(res.body as import("node:stream/web").ReadableStream), counter, createGunzip(), createWriteStream(tmp))
    await chmod(tmp, 0o755)
    await rename(tmp, target)
    return target
}

export async function ensureFfmpeg(opts: Parameters<typeof installFfmpeg>[0] = {}): Promise<string> {
    return (await findFfmpeg()) ?? installFfmpeg(opts)
}

/** An ffmpeg path from what callers pass to yt-dlp's --ffmpeg-location, which may be the folder. */
export async function ffmpegFromLocation(location: string): Promise<string | null> {
    if (await isFile(location)) return location
    const inDir = join(location, `ffmpeg${exe}`)
    return (await isFile(inDir)) ? inDir : null
}

/**
 * True when an MP4 is "fragmented": many small pieces (moof boxes) stuck together, which is
 * what you get when a site streams in pieces (HLS/DASH) and they're saved as-is. Computers play
 * these fine, but Telegram and some phones show a black picture with sound.
 */
export async function isFragmentedMp4(path: string): Promise<boolean> {
    const fh = await open(path, "r")
    try {
        const size = (await fh.stat()).size
        const head = Buffer.alloc(16)
        let pos = 0
        for (let i = 0; i < 64 && pos + 8 <= size; i++) {
            await fh.read(head, 0, 16, pos)
            let boxSize = head.readUInt32BE(0)
            const type = head.toString("latin1", 4, 8)
            if (type === "moof" || type === "mvex") return true
            if (boxSize === 1) boxSize = Number(head.readBigUInt64BE(8))
            else if (boxSize === 0) break
            if (boxSize < 8) break
            if (type === "moov") {
                // An "mvex" box inside moov also marks a fragmented file.
                const moov = Buffer.alloc(Math.min(boxSize, 1 << 20))
                await fh.read(moov, 0, moov.length, pos)
                if (moov.includes("mvex", 0, "latin1")) return true
            }
            pos += boxSize
        }
        return false
    } finally {
        await fh.close()
    }
}

/** Repack a file into one normal MP4 (no re-encoding, same quality). Replaces the file. */
export async function remuxToRegularMp4(path: string, ffmpeg: string, signal?: AbortSignal): Promise<void> {
    const tmp = join(dirname(path), `.fullcut-${Date.now()}.mp4`)
    const args = ["-v", "error", "-y", "-i", path, "-map", "0", "-c", "copy", "-movflags", "+faststart", tmp]
    try {
        await new Promise<void>((resolve, reject) => {
            const child = spawn(ffmpeg, args, { stdio: ["ignore", "ignore", "pipe"], windowsHide: true })
            let err = ""
            child.stderr.setEncoding("utf8")
            child.stderr.on("data", (d: string) => (err += d))
            const onAbort = () => child.kill()
            signal?.addEventListener("abort", onAbort, { once: true })
            child.on("error", reject)
            child.on("close", (code) => {
                signal?.removeEventListener("abort", onAbort)
                if (signal?.aborted) reject(signal.reason ?? new Error("Cancelled"))
                else if (code === 0) resolve()
                else reject(new Error(`ffmpeg couldn't repack the video: ${err.trim().split("\n").pop() ?? code}`))
            })
        })
        await rename(tmp, path)
    } catch (e) {
        await rm(tmp, { force: true })
        throw e
    }
}
