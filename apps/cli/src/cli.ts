import { createInterface } from "node:readline/promises"
import { resolve } from "node:path"
import { parseArgs } from "node:util"
import {
    download,
    findFullVersions,
    findFfmpeg,
    findYtDlp,
    installFfmpeg,
    formatDuration,
    installYtDlp,
    isUrl,
    realLength,
    resolveVideo,
    webSearchProviders,
    ytDlpVersion,
    type Candidate,
    type DownloadProgress,
    type FindResult,
} from "@fullcut/core/node"

declare const __VERSION__: string

/* ------------------------------------------------------------------ look */

const useColor = process.stdout.isTTY && !process.env.NO_COLOR
const paint = (code: string) => (s: string | number) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s))
const c = {
    bold: paint("1"),
    dim: paint("2"),
    accent: paint("38;2;255;90;54"),
    good: paint("32"),
    warn: paint("33"),
    bad: paint("31"),
}
const out = (s = "") => process.stdout.write(s + "\n")
const err = (s = "") => process.stderr.write(s + "\n")

function spinner(text: string) {
    if (!process.stderr.isTTY) {
        err(c.dim(text))
        return { update: (_: string) => {}, stop: () => {} }
    }
    const frames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"]
    let i = 0
    let label = text
    const t = setInterval(() => process.stderr.write(`\r\x1b[2K  ${c.accent(frames[i++ % frames.length])} ${label}`), 80)
    return {
        update: (s: string) => (label = s),
        stop: () => {
            clearInterval(t)
            process.stderr.write("\r\x1b[2K")
        },
    }
}

const bytes = (n: number | null) => {
    if (n == null) return ""
    const u = ["B", "KB", "MB", "GB"]
    let i = 0
    while (n >= 1024 && i < u.length - 1) {
        n /= 1024
        i++
    }
    return `${n.toFixed(i ? 1 : 0)} ${u[i]}`
}

function bar(p: DownloadProgress) {
    const width = 24
    const filled = p.percent == null ? 0 : Math.round((p.percent / 100) * width)
    const pct = p.percent == null ? "  …" : `${Math.floor(p.percent)}%`.padStart(4)
    const speed = p.speed ? `${bytes(p.speed)}/s` : ""
    const eta = p.eta != null ? `${formatDuration(p.eta)} left` : ""
    const stage = p.stage === "Downloading" ? "" : c.dim(p.stage)
    return `  ${c.accent("█".repeat(filled))}${c.dim("░".repeat(width - filled))} ${pct}  ${[speed, eta].filter(Boolean).join("  ")} ${stage}`
}

/* ------------------------------------------------------------------ help */

const HELP = `
  ${c.bold("fullcut")} ${c.dim(__VERSION__)}  Find the full version of a video, then download it.

  ${c.bold("Usage")}
    fullcut <link or title>          Find the longest version and offer to download it
    fullcut get <link> [--full]      Download a video (--full: download the longest version instead)
    fullcut length <link>            Check the real length, worked out from the video itself
    fullcut setup                    Install or update the downloader (yt-dlp) and ffmpeg

  ${c.bold("Options")}
    -o, --out <folder>     Where to save (default: this folder)
    -a, --audio            Save the sound only, as MP3 (needs ffmpeg)
    -q, --max <height>     Highest quality, e.g. 720
    -y, --yes              Don't ask, download the longest version
        --json             Print results as JSON
    -h, --help             Show this
    -v, --version          Show the version

  ${c.bold("Examples")}
    fullcut https://www.dailymotion.com/video/xc6ro92
    fullcut "Betrayed by Three Wolves, Claimed by an SSS-Rank Serpent"
    fullcut get https://youtu.be/dQw4w9WgXcQ --audio

  Downloads work on 1000+ sites through yt-dlp, installed on first use.
  Videos are saved as H.264 MP4 where possible, so they play everywhere, Telegram included.
  Only download what you have the right to.
`

/* ------------------------------------------------------------------ commands */

type Flags = { out: string; audio: boolean; max?: number; yes: boolean; json: boolean }

async function ensureDownloader({ withFfmpeg = false } = {}) {
    const steps: [string, () => Promise<unknown>, (o: { onProgress: (p: { received: number; total: number | null }) => void }) => Promise<unknown>][] = [
        ["the downloader (yt-dlp)", findYtDlp, installYtDlp],
    ]
    // ffmpeg joins video and sound and repacks files so they play everywhere (Telegram included).
    if (withFfmpeg) steps.push(["the video tool (ffmpeg)", findFfmpeg, installFfmpeg])
    for (const [name, find, install] of steps) {
        if (await find()) continue
        const s = spinner(`Getting ${name}, one time only…`)
        try {
            await install({ onProgress: ({ received, total }) => s.update(`Getting ${name}… ${bytes(received)}${total ? ` of ${bytes(total)}` : ""}`) })
        } finally {
            s.stop()
        }
    }
}

async function runDownload(url: string, flags: Flags) {
    await ensureDownloader({ withFfmpeg: true })
    out(`  ${c.dim("Saving to")} ${flags.out}`)
    let last = 0
    const file = await download(url, {
        outDir: flags.out,
        audioOnly: flags.audio,
        maxHeight: flags.max,
        onProgress(p) {
            if (!process.stdout.isTTY) return
            const now = Date.now()
            if (now - last < 100 && p.stage === "Downloading") return
            last = now
            process.stdout.write(`\r\x1b[2K${bar(p)}`)
        },
    })
    if (process.stdout.isTTY) process.stdout.write("\r\x1b[2K")
    out(`  ${c.good("✓")} Saved ${c.bold(file)}`)
}

function siteLabel(v: { site: string; uploader?: string }) {
    return [v.site, v.uploader].filter(Boolean).join(" · ")
}

function headline(r: FindResult) {
    const o = r.original
    if (r.verdict === "no-matches") return c.warn("No other uploads found.")
    if (r.verdict === "listed") return `Found ${r.candidates.length} version${r.candidates.length === 1 ? "" : "s"}, longest first:`
    if (r.verdict === "longer-found" && r.longest && o?.duration) {
        const times = r.longest.duration! / o.duration
        return c.good(`✓ There's a longer version: ${c.bold(formatDuration(r.longest.duration))} (${times >= 1.95 ? `${times.toFixed(0)}× longer` : `+${formatDuration(r.longest.duration! - o.duration)}`})`)
    }
    return c.good("✓ This looks like the whole thing. Nothing longer with the same title.")
}

function printResult(r: FindResult): Candidate[] {
    const o = r.original
    out()
    if (o) {
        out(`  ${c.bold(o.title)}`)
        out(`  ${c.dim(siteLabel(o))}${c.dim(" · ")}${formatDuration(o.duration)}`)
        out()
    } else {
        out(`  ${c.dim("Searched for")} ${c.bold(r.query)}`)
        out()
    }
    out(`  ${headline(r)}`)
    if (r.longestSimilar) {
        out(`  ${c.warn("!")} Also a ${c.bold(formatDuration(r.longestSimilar.duration))} upload under a close title: ${r.longestSimilar.title}`)
        out(`    ${c.dim("It may be the same show renamed. Check the first minute.")}`)
    }
    for (const s of r.sources.filter((s) => !s.ok)) out(`  ${c.warn("!")} Couldn't search ${s.site}: ${s.error}`)
    if (!r.candidates.length) return []

    const shown = r.candidates.slice(0, 12)
    const width = process.stdout.columns || 100
    out()
    out(c.dim(`       LENGTH    COPIES  TITLE`))
    shown.forEach((v, i) => {
        const n = String(i + 1).padStart(3)
        const len = formatDuration(v.duration).padEnd(9)
        const copies = `${v.copies}×`.padEnd(7)
        const tag = v.isOriginal ? c.accent(" (yours)") : v.match === "similar-title" ? c.dim(" similar title") : ""
        const room = Math.max(20, width - 34 - (v.isOriginal ? 8 : v.match === "similar-title" ? 14 : 0))
        const title = v.title.length > room ? v.title.slice(0, room - 1) + "…" : v.title
        const isTop = v === r.longest
        out(`  ${c.dim(n)}  ${isTop ? c.bold(c.good(len)) : len} ${c.dim(copies)} ${title}${tag}`)
        out(`  ${" ".repeat(5)}${c.dim(`${v.site} · ${v.url}`)}`)
    })
    if (r.candidates.length > shown.length) out(c.dim(`       …and ${r.candidates.length - shown.length} shorter`))
    if (r.parts.length) out(`\n  ${c.dim("Numbered parts:")} ${r.parts.map((p) => `#${p.part} ${formatDuration(p.duration)}`).join(", ")}`)
    out()
    return shown
}

async function find(input: string, flags: Flags) {
    const needsYtDlp = isUrl(input) && !/dailymotion\.com|dai\.ly/.test(input)
    if (needsYtDlp) await ensureDownloader()
    const s = spinner(isUrl(input) ? "Reading the link…" : "Searching…")
    let r: FindResult
    try {
        const original = isUrl(input) ? await resolveVideo(input) : null
        s.update(`Searching for other uploads${original ? ` of “${original.title.slice(0, 50)}”` : ""}…`)
        // YouTube search needs yt-dlp; skip it quietly when there's none yet.
        r = await findFullVersions(original ?? input, (await findYtDlp()) ? {} : { providers: webSearchProviders() })
    } finally {
        s.stop()
    }
    if (flags.json) return out(JSON.stringify(r, null, 2))

    const shown = printResult(r)
    const pick = r.longest && !r.longest.isOriginal ? r.longest : null
    if (!shown.length) return

    if (flags.yes) {
        const target = pick ?? r.longest ?? shown[0]
        return runDownload(target.url, flags)
    }
    if (!process.stdin.isTTY) return

    const rl = createInterface({ input: process.stdin, output: process.stdout })
    const defaultIdx = pick ? shown.indexOf(pick) + 1 : 0
    const prompt = defaultIdx
        ? `  Download #${defaultIdx}? ${c.dim("[Enter = yes, a number = that one, n = no]")} `
        : `  Download one? ${c.dim("[a number, or Enter to skip]")} `
    const answer = (await rl.question(prompt)).trim().toLowerCase()
    rl.close()
    let idx = 0
    if (answer === "" || answer === "y" || answer === "yes") idx = defaultIdx
    else if (/^\d+$/.test(answer)) idx = Number(answer)
    if (!idx || !shown[idx - 1]) return
    await runDownload(shown[idx - 1].url, flags)
}

async function get(url: string, full: boolean, flags: Flags) {
    if (!isUrl(url)) throw new Error("`get` needs a link. To search by title, run: fullcut \"<title>\"")
    if (!full) return runDownload(url, flags)
    if (!/dailymotion\.com|dai\.ly/.test(url)) await ensureDownloader()
    const s = spinner("Looking for the longest version…")
    let r: FindResult
    try {
        r = await findFullVersions(url)
    } finally {
        s.stop()
    }
    const target = r.longest ?? r.candidates[0]
    if (target && !target.isOriginal) out(`  ${c.good("✓")} Longest version: ${c.bold(formatDuration(target.duration))} ${c.dim(`(yours is ${formatDuration(r.original?.duration)})`)}`)
    else out(`  ${c.good("✓")} Yours is already the longest version.`)
    await runDownload(target && !target.isOriginal ? target.url : url, flags)
}

async function length(url: string, flags: Flags) {
    if (!isUrl(url)) throw new Error("`length` needs a link.")
    await ensureDownloader()
    const s = spinner("Measuring the video itself…")
    let info, real
    try {
        ;[info, real] = await Promise.all([resolveVideo(url), realLength(url)])
    } finally {
        s.stop()
    }
    if (flags.json) return out(JSON.stringify({ title: info.title, listed: info.duration, real: real.seconds, method: real.method, pieces: real.pieces }, null, 2))
    out()
    out(`  ${c.bold(info.title)}`)
    out(`  ${c.dim("The page says")}   ${formatDuration(info.duration)}`)
    out(`  ${c.dim("The video is")}    ${c.bold(formatDuration(real.seconds))} ${c.dim(real.method === "stream" ? `(added up from its ${real.pieces} pieces)` : "(as the site reports it)")}`)
    const diff = info.duration != null ? Math.abs(real.seconds - info.duration) : 0
    out(diff > 10 ? `  ${c.warn("!")} They don't match. The real length is the one above.` : `  ${c.good("✓")} They match. Nothing hidden or cut off.`)
    out()
}

async function setup() {
    const s = spinner("Downloading the latest yt-dlp…")
    let path: string
    try {
        path = await installYtDlp({ onProgress: ({ received, total }) => s.update(`Downloading the latest yt-dlp… ${bytes(received)}${total ? ` of ${bytes(total)}` : ""}`) })
    } finally {
        s.stop()
    }
    out(`  ${c.good("✓")} yt-dlp ${await ytDlpVersion()} is ready ${c.dim(`(${path})`)}`)
    await ensureDownloader({ withFfmpeg: true })
    out(`  ${c.good("✓")} ffmpeg is ready ${c.dim(`(${await findFfmpeg()})`)}`)
}

/* ------------------------------------------------------------------ main */

async function main() {
    const { values, positionals } = parseArgs({
        allowPositionals: true,
        options: {
            out: { type: "string", short: "o" },
            audio: { type: "boolean", short: "a" },
            max: { type: "string", short: "q" },
            yes: { type: "boolean", short: "y" },
            full: { type: "boolean" },
            json: { type: "boolean" },
            help: { type: "boolean", short: "h" },
            version: { type: "boolean", short: "v" },
        },
    })
    if (values.version) return out(__VERSION__)
    const [cmd, ...rest] = positionals
    if (values.help || !cmd) return out(HELP)

    const flags: Flags = {
        out: resolve(values.out ?? process.cwd()),
        audio: !!values.audio,
        max: values.max ? Number(values.max) || undefined : undefined,
        yes: !!values.yes,
        json: !!values.json,
    }

    switch (cmd) {
        case "get":
        case "download":
            if (!rest[0]) throw new Error("Which link? Example: fullcut get https://www.dailymotion.com/video/xc6ro92")
            return get(rest[0], !!values.full, flags)
        case "length":
            if (!rest[0]) throw new Error("Which link? Example: fullcut length https://www.dailymotion.com/video/xc6ro92")
            return length(rest[0], flags)
        case "setup":
        case "update":
            return setup()
        case "find":
            return find(rest.join(" "), flags)
        default:
            return find(positionals.join(" "), flags)
    }
}

main().catch((e: unknown) => {
    const msg = e instanceof Error ? e.message : String(e)
    err(`\n  ${c.bad("✗")} ${msg}\n`)
    process.exit(1)
})
