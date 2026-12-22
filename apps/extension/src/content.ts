/**
 * Runs on Dailymotion and YouTube pages.
 * - Tells the background which video the page shows (on YouTube, with its length, which no public API gives us).
 * - On Dailymotion, shows a small "Longer version: 45:09 →" chip under the title when one exists.
 * Everything visible lives in a shadow root, so the page's styles can't reach it and ours can't leak out.
 */
import { esc, formatDuration, fragment, longerVersion, videoPageKey } from "./shared"
import type { Job, PageVideo } from "./shared"

const isYouTube = location.hostname.endsWith("youtube.com")
const HOST_ID = "fullcut-chip-host"

let currentUrl = ""
let dismissedFor = ""

/* ------------------------------------------------------------------ talk to the background */

async function report(url: string) {
    if (!videoPageKey(url)) return
    const video = isYouTube ? await youtubeVideo(url) : undefined
    if (url !== location.href) return
    try {
        const job = (await chrome.runtime.sendMessage({ type: "page", url, video })) as Job | null
        if (job) show(job)
    } catch {
        // The extension was reloaded or updated; this page's copy of the script is orphaned.
    }
}

chrome.runtime.onMessage.addListener((msg: { type: string; job?: Job }) => {
    if (msg.type === "job" && msg.job) show(msg.job)
})

/** YouTube's title and length, read from the page once the player has loaded (skipping ads). */
async function youtubeVideo(url: string): Promise<PageVideo | undefined> {
    for (let i = 0; i < 40; i++) {
        if (url !== location.href) return undefined
        const id = new URL(url).searchParams.get("v") ?? url.match(/\/shorts\/([\w-]{11})/)?.[1]
        const flexy = document.querySelector("ytd-watch-flexy")
        // Right after switching videos the page still shows the old title for a moment.
        const fresh = !flexy || flexy.getAttribute("video-id") === id
        const player = document.querySelector("#movie_player")
        const media = document.querySelector<HTMLVideoElement>("#movie_player video")
        const title =
            document.querySelector("ytd-watch-metadata h1")?.textContent?.trim() ||
            document.querySelector('meta[name="title"]')?.getAttribute("content") ||
            ""
        const duration = media && Number.isFinite(media.duration) && media.duration > 0 ? media.duration : null
        if (fresh && title && duration && !player?.classList.contains("ad-showing")) return { title, duration: Math.round(duration) }
        await new Promise((r) => setTimeout(r, 500))
    }
    return undefined
}

/* ------------------------------------------------------------------ the chip (Dailymotion) */

function show(job: Job) {
    if (isYouTube) return
    const key = location.pathname.match(/\/video\/([a-z0-9]+)/i)?.[1]
    if (!key || job.key !== `dailymotion:${key}`) return
    const lv = job.status === "done" ? longerVersion(job.result) : null
    if (!lv || dismissedFor === location.href) return removeChip()
    void placeChip(lv.candidate.url, formatDuration(lv.candidate.duration), lv.phrase)
}

function removeChip() {
    document.getElementById(HOST_ID)?.remove()
}

/**
 * Where to put the chip: right after the title block. Dailymotion changes its markup now and then,
 * so try a few spots, and float the chip in the corner when none is found.
 */
function findAnchor(): HTMLElement | null {
    const selectors = ['[class*="VideoInfoTitle__videoTitle"]', '[data-testid="video-title"]', "main h1", "h1"]
    for (const s of selectors) {
        const el = document.querySelector<HTMLElement>(s)
        if (!el || el.offsetParent === null || !el.textContent?.trim()) continue
        // The title sits in a row that toggles the description; go below that row, not inside it.
        return el.closest<HTMLElement>('[class*="titleContainer"]') ?? el
    }
    return null
}

async function placeChip(href: string, length: string, phrase: string) {
    let title: HTMLElement | null = null
    for (let i = 0; i < 20 && !(title = findAnchor()); i++) await new Promise((r) => setTimeout(r, 300))

    removeChip()
    const host = document.createElement("div")
    host.id = HOST_ID
    const root = host.attachShadow({ mode: "open" })
    root.append(fragment(`<style>${CHIP_CSS}</style>
        <div class="wrap${title ? "" : " floating"}">
            <a class="chip" href="${esc(href)}" title="Open the longer upload (${esc(phrase)})">
                <span class="mark" aria-hidden="true">${MARK_SVG}</span>
                <span class="label">Longer version: <b>${esc(length)}</b></span>
                <span class="more">${esc(phrase)}</span>
                <span class="arrow" aria-hidden="true">→</span>
            </a>
            <button class="close" type="button" aria-label="Hide">×</button>
        </div>`))
    root.querySelector(".close")!.addEventListener("click", () => {
        dismissedFor = location.href
        removeChip()
    })
    if (title) title.insertAdjacentElement("afterend", host)
    else document.body.appendChild(host)
}

const MARK_SVG = `<svg viewBox="0 0 1024 1024" width="16" height="16"><rect width="1024" height="1024" rx="228" fill="#FF5A36"/><path d="M404 300 L724 480 L404 660 Z" fill="#fff" stroke="#fff" stroke-width="36" stroke-linejoin="round"/><rect x="236" y="756" width="552" height="44" rx="22" fill="#fff"/><rect x="236" y="724" width="44" height="108" rx="22" fill="#fff"/><rect x="744" y="724" width="44" height="108" rx="22" fill="#fff"/></svg>`

const CHIP_CSS = `
:host { all: initial; display: block; }
.wrap {
    --surface: #FFFFFF; --text: #141414; --muted: #6B6B6B; --line: rgba(0,0,0,0.10); --good: #1F9D55;
    display: inline-flex; align-items: center; gap: 2px; margin: 10px 0 4px;
    font: 500 13px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
    opacity: 1; transform: translateY(0);
    transition: opacity 200ms cubic-bezier(0.23, 1, 0.32, 1), transform 200ms cubic-bezier(0.23, 1, 0.32, 1);
}
@starting-style { .wrap { opacity: 0; transform: translateY(4px); } }
@media (prefers-color-scheme: dark) {
    .wrap { --surface: #18181A; --text: #F2F2F0; --muted: #9A9A9E; --line: rgba(255,255,255,0.12); --good: #3CC37A; }
}
.wrap.floating { position: fixed; right: 16px; bottom: 16px; z-index: 2147483000; margin: 0; }
.chip {
    display: inline-flex; align-items: center; gap: 8px; height: 32px; padding: 0 12px 0 8px;
    border-radius: 999px; background: var(--surface); color: var(--text); text-decoration: none;
    box-shadow: 0 0 0 1px var(--line), 0 1px 2px rgba(0,0,0,0.06);
    transition: transform 160ms ease-out, box-shadow 160ms ease;
}
.floating .chip { box-shadow: 0 0 0 1px var(--line), 0 8px 24px rgba(0,0,0,0.16); }
.chip:active { transform: scale(0.97); }
.chip:focus-visible, .close:focus-visible { outline: 2px solid #FF5A36; outline-offset: 2px; }
.mark { display: flex; }
.mark svg { display: block; border-radius: 4px; }
.label b { font-weight: 650; font-variant-numeric: tabular-nums; }
.more { color: var(--good); font-weight: 550; font-variant-numeric: tabular-nums; }
.arrow { color: var(--muted); transition: transform 160ms ease-out; }
.close {
    all: unset; cursor: pointer; width: 24px; height: 24px; border-radius: 999px; text-align: center;
    font-size: 16px; line-height: 24px; color: var(--muted); opacity: 0.7;
}
@media (hover: hover) and (pointer: fine) {
    .chip:hover { box-shadow: 0 0 0 1px var(--line), 0 2px 8px rgba(0,0,0,0.10); }
    .chip:hover .arrow { transform: translateX(2px); }
    .close:hover { opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
    .wrap { transition: opacity 200ms ease; transform: none; }
    @starting-style { .wrap { transform: none; } }
    .chip, .arrow { transition: none; }
}
`

/* ------------------------------------------------------------------ follow page changes */

// Both sites change videos without reloading the page.
function check() {
    if (location.href === currentUrl) return
    currentUrl = location.href
    removeChip()
    void report(currentUrl)
}
check()
setInterval(check, 800)
if (isYouTube) document.addEventListener("yt-navigate-finish", check)
