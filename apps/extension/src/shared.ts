import { dailymotionId, formatDuration, isUrl, youtubeId } from "@fullcut/core"
import type { Candidate, FindResult } from "@fullcut/core"

export { formatDuration }
export type { Candidate, FindResult }

export const APP_RELEASES = "https://github.com/princenedjoh/fullcut/releases/latest"

/** Where a check is up to. `done`/`total` count searches, so the popup can show real progress. */
export interface Job {
    key: string
    /** What was looked up: a link or a title. */
    input: string
    status: "checking" | "done" | "error"
    stage: "reading" | "searching"
    done: number
    total: number
    result?: FindResult
    error?: string
    /** Title and length we already know while the search runs. */
    title?: string
    duration?: number | null
    at: number
}

/** What a page tells the background about the video it shows (YouTube gives us the length this way). */
export interface PageVideo {
    title: string
    duration: number | null
}

export type Message =
    | { type: "tab-state"; tabId: number }
    | { type: "find"; input: string }
    | { type: "job"; key: string }
    | { type: "page"; url: string; video?: PageVideo }
    | { type: "retry"; key: string }

export interface TabState {
    url: string | null
    /** False when the tab isn't a video page FullCut can read. */
    supported: boolean
    job: Job | null
}

/** A stable cache key for a link or a title. */
export function keyFor(input: string): string {
    const s = input.trim()
    if (isUrl(s)) {
        const dm = dailymotionId(s)
        if (dm) return `dailymotion:${dm}`
        const yt = youtubeId(s)
        if (yt) return `youtube:${yt}`
        const vm = s.match(/vimeo\.com\/(\d+)/)?.[1]
        if (vm) return `vimeo:${vm}`
        return `url:${s}`
    }
    return `q:${s.toLowerCase().replace(/\s+/g, " ")}`
}

/** The video key of a page FullCut watches: Dailymotion videos and YouTube watch pages. */
export function videoPageKey(url: string | undefined | null): string | null {
    if (!url) return null
    try {
        const u = new URL(url)
        if (u.hostname === "www.dailymotion.com" && /^\/video\/[a-z0-9]+/i.test(u.pathname)) return keyFor(url)
        if (u.hostname === "www.youtube.com" && u.pathname === "/watch" && u.searchParams.get("v")) return keyFor(url)
        if (u.hostname === "www.youtube.com" && u.pathname.startsWith("/shorts/")) return keyFor(url)
    } catch {}
    return null
}

/** The longer upload worth pointing at, with how much longer it is. Null when there isn't one. */
export function longerVersion(r: FindResult | undefined | null) {
    if (!r || r.verdict !== "longer-found" || !r.longest?.duration || !r.original?.duration) return null
    const c = r.longest
    const ratio = c.duration! / r.original.duration!
    const extra = c.duration! - r.original.duration!
    return { candidate: c, ratio, extra, ...howMuchLonger(ratio, extra) }
}

/** "3× longer" for big jumps, "23 min longer" for small ones. `badge` fits the toolbar icon (4 characters). */
export function howMuchLonger(ratio: number, extra: number) {
    if (ratio >= 1.95) {
        const x = Math.round(ratio)
        return { phrase: `${x}× longer`, badge: `${x}×` }
    }
    const min = Math.round(extra / 60)
    if (min >= 90) {
        const h = Math.round(extra / 3600)
        return { phrase: `${formatDuration(extra)} longer`, badge: `+${h}h` }
    }
    return { phrase: `${min} min longer`, badge: `+${min}m` }
}

export const downloadLink = (url: string) => `fullcut://download?url=${encodeURIComponent(url)}`
export const cliCommand = (url: string) => `npx fullcut get "${url}"`

export const siteName = (site: string) =>
    ({ dailymotion: "Dailymotion", youtube: "YouTube", vimeo: "Vimeo" })[site] ?? site.charAt(0).toUpperCase() + site.slice(1)

/**
 * Turn markup we built (every dynamic value passed through `esc`) into nodes.
 * DOMParser never runs scripts, and the nodes are inert until we insert them.
 */
export function fragment(html: string): DocumentFragment {
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html")
    const frag = document.createDocumentFragment()
    frag.append(...Array.from(doc.body.childNodes))
    return frag
}

export const esc = (s: unknown) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
