import type { LinkAction } from "../shared/api"

export const PROTOCOL = "fullcut"

/** Only ever hand web pages to yt-dlp or the browser. */
export function isWebUrl(s: unknown): s is string {
    if (typeof s !== "string" || s.length > 4096) return false
    try {
        const u = new URL(s)
        return u.protocol === "http:" || u.protocol === "https:"
    } catch {
        return false
    }
}

/**
 * fullcut://download?url=<encoded video link> or fullcut://find?url=<encoded>.
 * Anything else is ignored.
 */
export function parseLink(raw: string): LinkAction | null {
    let u: URL
    try {
        u = new URL(raw)
    } catch {
        return null
    }
    if (u.protocol !== `${PROTOCOL}:`) return null
    // "fullcut://find?url=" puts "find" in the host; "fullcut:find?url=" puts it in the path.
    const action = (u.hostname || u.pathname).replace(/^\/+|\/+$/g, "").toLowerCase()
    const url = u.searchParams.get("url")
    if (!isWebUrl(url)) return null
    if (action === "download") return { kind: "download", url }
    if (action === "find") return { kind: "find", url }
    return null
}

/** A fullcut:// link among command-line arguments (Windows and Linux pass it this way). */
export const linkInArgs = (argv: string[]) => argv.find((a) => a.toLowerCase().startsWith(`${PROTOCOL}:`))
