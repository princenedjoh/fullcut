import { classifyMatch, cleanTitle, partNumber, searchQueries } from "./title.js"
import { isUrl, webResolvers, webSearchProviders } from "./sites.js"
import type { Candidate, FetchLike, FindResult, Resolver, SearchProvider, SourceStatus, Video } from "./types.js"

export interface FindOptions {
    /** Used to read the starting link. The first one whose `matches` is true wins. */
    resolvers?: Resolver[]
    /** Sites to search for other uploads. */
    providers?: SearchProvider[]
    fetch?: FetchLike
    signal?: AbortSignal
}

/** Uploads whose lengths differ by at most this many seconds count as copies of one file. */
const SAME_LENGTH_SECONDS = 4

const matchRank = (c: { match: string }) => (c.match === "same-title" ? 2 : 1)

/** Better representative first: closer title, then more views. */
function better(a: Candidate, b: Candidate) {
    return matchRank(b) - matchRank(a) || b.score - a.score || (b.views ?? 0) - (a.views ?? 0)
}

/** Read the title and length of a link with the first resolver that understands it. */
export async function resolveVideo(url: string, opts: FindOptions = {}): Promise<Video> {
    const resolvers = opts.resolvers ?? webResolvers(opts.fetch)
    const r = resolvers.find((x) => x.matches(url))
    if (!r) throw new Error("FullCut can't read this kind of link here. Try the app or the command-line tool, which read almost any site.")
    const v = await r.resolve(url, { signal: opts.signal })
    if (!v) throw new Error("Couldn't read that video. It may be private or deleted.")
    return v
}

/**
 * Find the longest uploads of a video.
 *
 * Pass a link (we read its title and length first), a video you already have, or a plain title.
 * We search each site with the cleaned title, once normally and once asking only for videos longer
 * than the one you have, then group re-uploads of the same file by length.
 */
export async function findFullVersions(input: string | Video, opts: FindOptions = {}): Promise<FindResult> {
    const providers = opts.providers ?? webSearchProviders(opts.fetch)

    let original: Video | null = null
    let title: string
    if (typeof input !== "string") {
        original = input
        title = input.title
    } else if (isUrl(input)) {
        original = await resolveVideo(input.trim(), opts)
        title = original.title
    } else {
        title = input.trim()
    }

    const queries = searchQueries(title)
    const query = queries[0] ?? cleanTitle(title)
    const minDuration = original?.duration ? original.duration + 60 : undefined

    // Every (site, query, filter) search runs at once.
    const jobs: { site: string; run: Promise<Video[]> }[] = []
    for (const p of providers) {
        for (const q of queries) {
            jobs.push({ site: p.site, run: p.search(q, { signal: opts.signal }) })
            if (minDuration) jobs.push({ site: p.site, run: p.search(q, { signal: opts.signal, minDuration }) })
        }
    }
    const settled = await Promise.allSettled(jobs.map((j) => j.run))

    const sources = new Map<string, SourceStatus>()
    const seen = new Map<string, Video>()
    settled.forEach((r, i) => {
        const site = jobs[i].site
        const status = sources.get(site) ?? { site, ok: false }
        if (r.status === "fulfilled") {
            status.ok = true
            delete status.error
            for (const v of r.value) seen.set(`${v.site}:${v.id}`, v)
        } else if (!status.ok) {
            status.error = r.reason instanceof Error ? r.reason.message : String(r.reason)
        }
        sources.set(site, status)
    })
    if (opts.signal?.aborted) throw opts.signal.reason ?? new Error("Cancelled")
    if (original) seen.set(`${original.site}:${original.id}`, original)

    const originalKey = original ? `${original.site}:${original.id}` : null
    const matched: (Candidate & { key: string })[] = []
    for (const [key, v] of seen) {
        const isOriginal = key === originalKey
        const m = isOriginal ? { match: "same-title" as const, score: 1 } : classifyMatch(title, v.title)
        if (!m) continue
        matched.push({ ...v, ...m, copies: 1, part: partNumber(v.title), isOriginal, key })
    }

    // Group re-uploads of the same file by length. Unknown lengths stay on their own.
    const byLength = [...matched].sort((a, b) => (b.duration ?? -1) - (a.duration ?? -1))
    const groups: (typeof matched)[] = []
    for (const c of byLength) {
        const g = groups.find((g) => c.duration != null && g[0].duration != null && Math.abs(g[0].duration - c.duration) <= SAME_LENGTH_SECONDS)
        if (g) g.push(c)
        else groups.push([c])
    }
    const candidates: Candidate[] = groups.map((g) => {
        const sameTitle = g.filter((c) => c.match === "same-title")
        const pool = sameTitle.length ? sameTitle : g
        const rep = [...pool].sort(better)[0]
        const { key: _key, ...rest } = rep
        return { ...rest, copies: g.length, isOriginal: g.some((c) => c.isOriginal) || undefined }
    })

    const sameTitle = candidates.filter((c) => c.match === "same-title" && c.duration != null)
    const longest = sameTitle[0] ?? null
    const similar = candidates.filter((c) => c.match === "similar-title" && c.duration != null)
    const longestSimilar = similar[0] && (!longest || (similar[0].duration ?? 0) > (longest.duration ?? 0) * 1.1) ? similar[0] : null

    const isLonger = (c: Candidate | null) => !!(c && original?.duration && c.duration && c.duration >= original.duration * 1.1 + 30)

    let verdict: FindResult["verdict"]
    if (!candidates.length) verdict = "no-matches"
    else if (!original?.duration) verdict = "listed"
    else if (isLonger(longest)) verdict = "longer-found"
    else verdict = "looks-complete"

    // Numbered parts with the same title, one per number.
    const partsByNumber = new Map<number, Candidate>()
    for (const c of matched) {
        if (c.part == null || c.match !== "same-title") continue
        const prev = partsByNumber.get(c.part)
        const { key: _key, ...rest } = c
        if (!prev || better(rest, prev) < 0) partsByNumber.set(c.part, rest)
    }
    const parts = partsByNumber.size >= 2 ? [...partsByNumber.values()].sort((a, b) => a.part! - b.part!) : []

    return {
        original,
        query,
        candidates,
        longest,
        longestSimilar: longestSimilar && (isLonger(longestSimilar) || !original?.duration) ? longestSimilar : null,
        verdict,
        parts,
        sources: [...sources.values()],
    }
}
