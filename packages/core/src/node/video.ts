import { join } from "node:path"
import type { Resolver, SearchProvider, Video } from "../types.js"
import { ensureFfmpeg, ffmpegFromLocation, findFfmpeg, isFragmentedMp4, remuxToRegularMp4 } from "./ffmpeg.js"
import { runYtDlp, ytDlpError } from "./ytdlp.js"

interface YtDlpInfo {
    id: string
    title: string
    duration?: number
    webpage_url?: string
    original_url?: string
    url?: string
    uploader?: string
    channel?: string
    thumbnail?: string
    view_count?: number
    extractor_key?: string
    extractor?: string
    ie_key?: string
}

const siteName = (i: YtDlpInfo) => (i.extractor_key || i.ie_key || i.extractor || "web").toLowerCase().replace(/:.*$/, "")

const toVideo = (i: YtDlpInfo, fallbackUrl?: string): Video => ({
    id: i.id,
    site: siteName(i),
    url: i.webpage_url || i.original_url || fallbackUrl || i.url || "",
    title: i.title,
    duration: typeof i.duration === "number" ? i.duration : null,
    uploader: i.uploader || i.channel,
    thumbnail: i.thumbnail,
    views: i.view_count,
})

/** Title, length and uploader of any link yt-dlp understands. */
export async function getInfo(url: string, opts: { signal?: AbortSignal } = {}): Promise<Video> {
    const r = await runYtDlp(["-J", "--no-playlist", "--no-warnings", url], opts)
    if (r.code !== 0) throw new Error(ytDlpError(r.stderr))
    return toVideo(JSON.parse(r.stdout) as YtDlpInfo, url)
}

/** Reads any site (1000+), for the command-line tool and desktop app. */
export const ytDlpResolver = (): Resolver => ({
    site: "any",
    matches: (url) => /^https?:\/\//i.test(url),
    resolve: (url, opts) => getInfo(url, opts),
})

/** Searches YouTube through yt-dlp (no API key needed). */
export const youtubeSearch = (count = 40): SearchProvider => ({
    site: "youtube",
    async search(query, opts) {
        // YouTube search can't filter by length; adding "full" pulls long uploads up.
        const q = opts?.minDuration ? `${query} full` : query
        const r = await runYtDlp(["--flat-playlist", "-J", "--no-warnings", `ytsearch${count}:${q}`], { signal: opts?.signal })
        if (r.code !== 0) throw new Error(ytDlpError(r.stderr))
        const data = JSON.parse(r.stdout) as { entries?: YtDlpInfo[] }
        return (data.entries ?? [])
            .filter((e) => e && e.id && e.title)
            .map((e) => ({
                ...toVideo(e),
                site: "youtube",
                url: `https://www.youtube.com/watch?v=${e.id}`,
                thumbnail: e.thumbnail || `https://i.ytimg.com/vi/${e.id}/hqdefault.jpg`,
            }))
            .filter((v) => !opts?.minDuration || (v.duration ?? 0) >= opts.minDuration)
    },
})

export interface DownloadProgress {
    /** 0 to 100, or null while yt-dlp doesn't know yet. */
    percent: number | null
    downloadedBytes: number | null
    totalBytes: number | null
    /** Bytes per second. */
    speed: number | null
    /** Seconds left. */
    eta: number | null
    /** What's happening, e.g. "Downloading", "Merging audio and video". */
    stage: string
}

export interface DownloadOptions {
    /** Folder to save into. */
    outDir: string
    /** Save sound only, as MP3. Needs ffmpeg. */
    audioOnly?: boolean
    /** Highest video height, e.g. 720. Default: best available. */
    maxHeight?: number
    /** Folder or file of ffmpeg, so yt-dlp can join audio and video and convert. Default: FullCut's own copy, fetched on first need. */
    ffmpegPath?: string
    /**
     * Prefer formats that play everywhere (H.264 video, AAC sound) over newer ones like AV1,
     * which Telegram, older phones and some TVs show as a black picture. Default true.
     */
    compatible?: boolean
    onProgress?: (p: DownloadProgress) => void
    signal?: AbortSignal
}

const num = (s: string | undefined) => {
    if (!s || s === "NA" || s === "None") return null
    const n = Number(s)
    return Number.isFinite(n) ? n : null
}

/** Download a video. Resolves with the saved file's path. */
export async function download(url: string, opts: DownloadOptions): Promise<string> {
    const args = [
        "--no-playlist",
        "--no-warnings",
        "--newline",
        "--progress",
        "--progress-template",
        "download:FCPROG %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s %(progress.speed)s %(progress.eta)s %(progress.fragment_index)s %(progress.fragment_count)s",
        "--print",
        "after_move:FCFILE %(filepath)s",
        "-o",
        join(opts.outDir, "%(title).150B [%(id)s].%(ext)s"),
    ]
    // ffmpeg joins video and sound, makes MP3s and repacks pieced-together files.
    const ffmpeg = opts.ffmpegPath ? await ffmpegFromLocation(opts.ffmpegPath) : ((await findFfmpeg()) ?? (await ensureFfmpeg({ signal: opts.signal }).catch(() => null)))
    if (ffmpeg) args.push("--ffmpeg-location", ffmpeg)
    if (opts.audioOnly) args.push("-x", "--audio-format", "mp3")
    else {
        // Sort: H.264 + AAC first (plays everywhere), then the highest resolution allowed.
        const sort = opts.compatible === false ? [] : ["vcodec:h264", "acodec:aac"]
        if (opts.maxHeight) sort.push(`res:${opts.maxHeight}`)
        if (sort.length) args.push("-S", sort.join(","))
        if (ffmpeg) args.push("--merge-output-format", "mp4")
    }
    args.push(url)

    let file: string | null = null
    const report = (p: Partial<DownloadProgress>) =>
        opts.onProgress?.({ percent: null, downloadedBytes: null, totalBytes: null, speed: null, eta: null, stage: "Downloading", ...p })

    report({ stage: "Starting" })
    const r = await runYtDlp(args, {
        signal: opts.signal,
        onLine(line) {
            if (line.startsWith("FCFILE ")) {
                file = line.slice(7).trim()
                return
            }
            if (line.startsWith("FCPROG ")) {
                const [done, total, estimate, speed, eta, fragIndex, fragCount] = line.slice(7).split(" ").map(num)
                const size = total ?? estimate
                let percent = done != null && size ? (done / size) * 100 : null
                if (percent == null && fragIndex != null && fragCount) percent = (fragIndex / fragCount) * 100
                report({ percent: percent == null ? null : Math.min(100, percent), downloadedBytes: done, totalBytes: size, speed, eta })
                return
            }
            if (/\[Merger\]|\[ExtractAudio\]|\[FixupM3u8\]|\[VideoConvertor\]/.test(line)) report({ stage: "Finishing up", percent: 100 })
        },
        onStderrLine(line) {
            if (/\[Merger\]|\[ExtractAudio\]|\[Fixup/.test(line)) report({ stage: "Finishing up", percent: 100 })
        },
    })
    if (r.code !== 0) throw new Error(ytDlpError(r.stderr))
    if (!file) throw new Error("yt-dlp finished but didn't say where it saved the file.")
    const saved: string = file
    // Sites that stream in pieces give an MP4 made of hundreds of fragments. Players on a computer
    // cope, Telegram shows a black picture. Repack into one normal MP4 (same quality, takes seconds).
    if (ffmpeg && /\.(mp4|m4a|mov)$/i.test(saved) && (await isFragmentedMp4(saved))) {
        report({ stage: "Making it play everywhere", percent: 100 })
        await remuxToRegularMp4(saved, ffmpeg, opts.signal)
    }
    report({ stage: "Done", percent: 100 })
    return saved
}

export interface RealLength {
    seconds: number
    /** "stream": we added up the video's actual pieces. "site": we used the length the site reports. */
    method: "stream" | "site"
    pieces?: number
}

/**
 * The video's real length, worked out from the stream itself (the list of pieces it's
 * made of), not just the number on the page. Falls back to the site's number.
 */
export async function realLength(url: string, opts: { signal?: AbortSignal } = {}): Promise<RealLength> {
    const r = await runYtDlp(["-g", "--no-playlist", "--no-warnings", url], opts)
    if (r.code !== 0) throw new Error(ytDlpError(r.stderr))
    const streams = r.stdout.trim().split(/\r?\n/).filter(Boolean)
    for (const s of streams) {
        if (!/\.m3u8(\?|$)/.test(s)) continue
        const total = await sumPlaylist(s, opts.signal)
        if (total) return { seconds: total.seconds, pieces: total.pieces, method: "stream" }
    }
    const info = await getInfo(url, opts)
    if (info.duration == null) throw new Error("This site doesn't say how long the video is.")
    return { seconds: info.duration, method: "site" }
}

async function sumPlaylist(url: string, signal?: AbortSignal, depth = 0): Promise<{ seconds: number; pieces: number } | null> {
    const res = await fetch(url, { signal })
    if (!res.ok) return null
    const text = await res.text()
    if (text.includes("#EXT-X-STREAM-INF") && depth < 2) {
        // A list of qualities: open the first one.
        const lines = text.split(/\r?\n/)
        const i = lines.findIndex((l) => l.startsWith("#EXT-X-STREAM-INF"))
        const next = lines.slice(i + 1).find((l) => l && !l.startsWith("#"))
        return next ? sumPlaylist(new URL(next, url).toString(), signal, depth + 1) : null
    }
    let seconds = 0
    let pieces = 0
    for (const m of text.matchAll(/#EXTINF:([\d.]+)/g)) {
        seconds += Number(m[1])
        pieces++
    }
    return pieces ? { seconds, pieces } : null
}
