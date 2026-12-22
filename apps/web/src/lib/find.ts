import { findFullVersions, isUrl, webResolvers, webSearchProviders } from "@fullcut/core"
import type { FindResult, Resolver, SearchProvider, Video } from "@fullcut/core"

/* Server-side helpers shared by /api/find and /api/find/stream. */

export const MAX_INPUT = 500

/** How long a result is reused. Uploads don't change by the minute. */
export const CACHE_SECONDS = 6 * 60 * 60

export const CDN_CACHE_HEADER = `public, max-age=300, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=86400`

export class InputError extends Error {
    constructor(
        message: string,
        public status = 400,
    ) {
        super(message)
    }
}

/** Trim and check the `q` parameter. Throws InputError with a plain message when it's no good. */
export function readQuery(raw: string | null): string {
    const q = (raw ?? "").trim()
    if (!q) throw new InputError("Add a video link or a title with ?q=")
    if (q.length > MAX_INPUT) throw new InputError(`That's too long. Keep it under ${MAX_INPUT} characters.`)
    if (/^[a-z][a-z0-9+.-]*:/i.test(q) && !isUrl(q)) throw new InputError("Links need to start with http:// or https://")
    if (!isUrl(q) && q.replace(/\W/g, "").length < 2) throw new InputError("Type a bit more of the title.")
    return q
}

/* ------------------------------------------------------------------ cache */

const cache = new Map<string, { at: number; result: FindResult }>()
const MAX_CACHED = 500

const cacheKey = (q: string) => (isUrl(q) ? q.trim() : q.trim().toLowerCase().replace(/\s+/g, " "))

export function cached(q: string): FindResult | null {
    const hit = cache.get(cacheKey(q))
    if (!hit) return null
    if (Date.now() - hit.at > CACHE_SECONDS * 1000) {
        cache.delete(cacheKey(q))
        return null
    }
    return hit.result
}

function remember(q: string, result: FindResult) {
    const key = cacheKey(q)
    cache.delete(key)
    cache.set(key, { at: Date.now(), result })
    while (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value!)
}

/* ------------------------------------------------------------------ per-IP limit */

const WINDOW_MS = 60_000
const PER_WINDOW = 12
const hits = new Map<string, number[]>()

export function clientIp(req: Request): string {
    const fwd = req.headers.get("x-forwarded-for")
    return (fwd?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "unknown").trim()
}

/** Counts a fresh (uncached) search for this IP. Returns seconds to wait when over the limit, else 0. */
export function overLimit(ip: string): number {
    const now = Date.now()
    const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
    if (recent.length >= PER_WINDOW) {
        hits.set(ip, recent)
        return Math.ceil((WINDOW_MS - (now - recent[0])) / 1000)
    }
    recent.push(now)
    hits.set(ip, recent)
    if (hits.size > 5000) {
        for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k)
    }
    return 0
}

/* ------------------------------------------------------------------ the search */

export type Progress =
    | { type: "original"; video: Video }
    | { type: "searching"; done: number; total: number }

/** Errors from the sites are technical ("api.dailymotion.com answered 404"); say it plainly instead. */
function friendly(err: unknown): string {
    const msg = err instanceof Error ? err.message : String(err)
    if (/answered 40[0-9]/.test(msg)) return "Couldn't read that video. It may be private, deleted or a mistyped link."
    if (/answered 5\d\d|fetch failed|ENOTFOUND|ECONNRESET|timed? ?out/i.test(msg)) return "The video site didn't answer. Try again in a minute."
    return msg
}

/**
 * Runs a find (or returns a cached one), reporting progress as it goes:
 * the starting video once its link is read, then how many searches have come back.
 */
export async function runFind(q: string, opts: { signal?: AbortSignal; onProgress?: (p: Progress) => void } = {}): Promise<FindResult> {
    const hit = cached(q)
    if (hit) return hit

    const report = opts.onProgress ?? (() => {})
    const resolvers: Resolver[] = webResolvers().map((r) => ({
        ...r,
        async resolve(url, o) {
            const v = await r.resolve(url, o)
            if (v) report({ type: "original", video: v })
            return v
        },
    }))

    let total = 0
    let done = 0
    const providers: SearchProvider[] = webSearchProviders().map((p) => ({
        site: p.site,
        async search(query, o) {
            total++
            report({ type: "searching", done, total })
            try {
                return await p.search(query, o)
            } finally {
                done++
                report({ type: "searching", done, total })
            }
        },
    }))

    try {
        const result = await findFullVersions(q, { resolvers, providers, signal: opts.signal })
        // A site that failed this time may answer next time, so only keep complete results.
        if (result.sources.every((s) => s.ok)) remember(q, result)
        return result
    } catch (err) {
        if (opts.signal?.aborted) throw err
        throw new InputError(friendly(err), 422)
    }
}
