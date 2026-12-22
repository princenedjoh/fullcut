import { spawn } from "node:child_process"
import { createWriteStream } from "node:fs"
import { chmod, mkdir, rename, stat } from "node:fs/promises"
import { Readable, Transform } from "node:stream"
import { pipeline } from "node:stream/promises"
import { homedir } from "node:os"
import { delimiter, join } from "node:path"

/**
 * FullCut downloads through yt-dlp, the open-source downloader that understands
 * over a thousand sites. We keep our own copy in ~/.fullcut/bin so people don't
 * have to install anything, and so we can keep it fresh (sites change often).
 */

export const dataDir = () => process.env.FULLCUT_HOME || join(homedir(), ".fullcut")
export const binDir = () => join(dataDir(), "bin")

const exe = process.platform === "win32" ? ".exe" : ""
export const managedYtDlpPath = () => join(binDir(), `yt-dlp${exe}`)

/** The yt-dlp release file for this computer. */
export function ytDlpAssetName(platform: NodeJS.Platform = process.platform, arch: string = process.arch): string {
    if (platform === "win32") return arch === "arm64" ? "yt-dlp_arm64.exe" : arch === "ia32" ? "yt-dlp_x86.exe" : "yt-dlp.exe"
    if (platform === "darwin") return "yt-dlp_macos"
    if (platform === "linux") return arch === "arm64" ? "yt-dlp_linux_aarch64" : arch === "arm" ? "yt-dlp_linux_armv7l" : "yt-dlp_linux"
    throw new Error(`No yt-dlp build for ${platform}/${arch}. Install yt-dlp yourself and set FULLCUT_YTDLP to its path.`)
}

const exists = async (p: string) => {
    try {
        return (await stat(p)).isFile()
    } catch {
        return false
    }
}

async function onPath(name: string): Promise<string | null> {
    for (const dir of (process.env.PATH || "").split(delimiter)) {
        if (!dir) continue
        const p = join(dir, name + exe)
        if (await exists(p)) return p
    }
    return null
}

/** Where yt-dlp is: $FULLCUT_YTDLP, then our own copy, then one on PATH. Null if none. */
export async function findYtDlp(): Promise<string | null> {
    if (process.env.FULLCUT_YTDLP && (await exists(process.env.FULLCUT_YTDLP))) return process.env.FULLCUT_YTDLP
    if (await exists(managedYtDlpPath())) return managedYtDlpPath()
    return onPath("yt-dlp")
}

export interface InstallProgress {
    received: number
    total: number | null
}

/** Download the latest yt-dlp into ~/.fullcut/bin. Replaces an older copy. */
export async function installYtDlp(opts: { onProgress?: (p: InstallProgress) => void; signal?: AbortSignal } = {}): Promise<string> {
    const asset = ytDlpAssetName()
    const url = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${asset}`
    const res = await fetch(url, { signal: opts.signal, redirect: "follow" })
    if (!res.ok || !res.body) throw new Error(`Couldn't download yt-dlp (GitHub answered ${res.status}).`)
    const total = Number(res.headers.get("content-length")) || null
    await mkdir(binDir(), { recursive: true })
    const target = managedYtDlpPath()
    const tmp = `${target}.download`
    // Write straight to disk as it arrives.
    let received = 0
    const counter = new Transform({
        transform(chunk: Buffer, _enc, done) {
            received += chunk.length
            opts.onProgress?.({ received, total })
            done(null, chunk)
        },
    })
    await pipeline(Readable.fromWeb(res.body as import("node:stream/web").ReadableStream), counter, createWriteStream(tmp))
    await chmod(tmp, 0o755)
    await rename(tmp, target)
    return target
}

/** yt-dlp's path, downloading it first if there's none. */
export async function ensureYtDlp(opts: Parameters<typeof installYtDlp>[0] = {}): Promise<string> {
    return (await findYtDlp()) ?? installYtDlp(opts)
}

export interface RunResult {
    code: number
    stdout: string
    stderr: string
}

/** Run yt-dlp and collect its output. `onLine` sees stdout line by line as it comes. */
export async function runYtDlp(
    args: string[],
    opts: { signal?: AbortSignal; onLine?: (line: string) => void; onStderrLine?: (line: string) => void; bin?: string } = {},
): Promise<RunResult> {
    const bin = opts.bin ?? (await ensureYtDlp())
    return new Promise((resolve, reject) => {
        // Its own process group, so cancelling also stops the helper process yt-dlp's packaged builds start.
        const child = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, detached: process.platform !== "win32" })
        let stdout = ""
        let stderr = ""
        let outBuf = ""
        let errBuf = ""
        const lines = (buf: string, cb?: (l: string) => void) => {
            const parts = buf.split(/\r?\n|\r/)
            const rest = parts.pop() ?? ""
            if (cb) for (const l of parts) if (l) cb(l)
            return rest
        }
        child.stdout.setEncoding("utf8")
        child.stderr.setEncoding("utf8")
        child.stdout.on("data", (d: string) => {
            stdout += d
            outBuf = lines(outBuf + d, opts.onLine)
        })
        child.stderr.on("data", (d: string) => {
            stderr += d
            errBuf = lines(errBuf + d, opts.onStderrLine)
        })
        const onAbort = () => {
            if (child.pid == null) return
            if (process.platform === "win32") spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true })
            else {
                try {
                    process.kill(-child.pid, "SIGTERM")
                } catch {
                    child.kill()
                }
            }
        }
        opts.signal?.addEventListener("abort", onAbort, { once: true })
        child.on("error", (e) => {
            opts.signal?.removeEventListener("abort", onAbort)
            reject(e)
        })
        child.on("close", (code) => {
            opts.signal?.removeEventListener("abort", onAbort)
            if (outBuf && opts.onLine) opts.onLine(outBuf)
            if (errBuf && opts.onStderrLine) opts.onStderrLine(errBuf)
            if (opts.signal?.aborted) return reject(opts.signal.reason ?? new Error("Cancelled"))
            resolve({ code: code ?? 1, stdout, stderr })
        })
    })
}

/** The last "ERROR:" line yt-dlp printed, cleaned up for people. */
export function ytDlpError(stderr: string): string {
    const lines = stderr.split(/\r?\n/).filter((l) => l.startsWith("ERROR:"))
    const last = lines.pop()?.replace(/^ERROR:\s*/, "").replace(/^\[[^\]]+\]\s*[\w-]+:\s*/, "")
    return last || stderr.trim().split(/\r?\n/).pop() || "yt-dlp failed"
}

/** The version of the yt-dlp we'd use, or null. */
export async function ytDlpVersion(): Promise<string | null> {
    const bin = await findYtDlp()
    if (!bin) return null
    const r = await runYtDlp(["--version"], { bin })
    return r.code === 0 ? r.stdout.trim() : null
}
