/**
 * Title matching. Re-uploads of short dramas pile noise onto the real name
 * ("- FULL ✅", "| Full Short Drama (Eng Sub)", "HD", "2026"), so we strip that
 * and compare the words that are left.
 */

/** Phrases removed before comparing, longest first so "full short drama" goes before "full". */
const NOISE_PHRASES = [
    "full short drama",
    "full drama english subtitles",
    "english subtitles",
    "english subtitle",
    "english sub",
    "eng sub",
    "engsub",
    "full episodes",
    "all episodes",
    "full episode",
    "full movie",
    "full film",
    "full series",
    "mini movie",
    "movie version",
    "short drama",
    "full drama",
    "watch the full movie",
    "complete episodes",
    "new drama",
]

const NOISE_WORDS = new Set([
    "full", "fullmovie", "complete", "hd", "fhd", "uhd", "4k", "1080p", "720p", "new", "latest", "trending",
    "eng", "english", "sub", "subs", "subbed", "subtitle", "subtitles", "dub", "dubbed",
    "drama", "dramas", "cdrama", "kdrama", "shortdrama", "short", "shorts", "movie", "movies", "film", "films",
    "mini", "series", "version", "watch", "episode", "episodes", "ep", "eps", "official", "vertical", "verticaldrama",
    "reelshort", "dramabox", "shortmax", "goodshort", "netshort", "flextv", "full_movie",
])

const STOP_WORDS = new Set([
    "a", "an", "the", "by", "of", "to", "and", "in", "on", "for", "with", "at", "from", "is", "it", "its", "as",
    "my", "me", "i", "you", "your", "his", "her", "he", "she", "we", "our", "they", "their", "be", "was", "are",
    "after", "who", "that", "this", "but", "or", "so",
])

/** Lowercase, drop hashtags, brackets' noise, punctuation, years and filler words. */
export function cleanTitle(title: string): string {
    let t = title.toLowerCase().normalize("NFKC")
    t = t.replace(/#\S+/g, " ") // hashtags
    t = t.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}️]/gu, " ") // emoji, ✅
    t = t.replace(/[’']/g, "")
    t = t.replace(/[^\p{L}\p{N}]+/gu, " ")
    t = ` ${t} `
    for (const p of NOISE_PHRASES) t = t.split(` ${p} `).join(" ")
    t = t.replace(/\b(19|20)\d{2}\b/g, " ") // years
    t = t.replace(/\b(?:part|pt|ep|episode)\s*\d{1,3}\b/g, " ")
    const words = t.split(/\s+/).filter((w) => w && !NOISE_WORDS.has(w))
    return words.join(" ").trim()
}

/** A light stem so "wolves"/"wolve" and "serpents"/"serpent" line up. */
const stem = (w: string) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w)

/** The words that carry meaning, for comparing two titles. */
export function titleTokens(title: string): Set<string> {
    return new Set(
        cleanTitle(title)
            .split(" ")
            .filter((w) => w && !STOP_WORDS.has(w))
            .map(stem),
    )
}

export interface TitleSimilarity {
    /** Shared words / all words. 1 means the same words. */
    jaccard: number
    /** Shared words / words in the shorter title. 1 means one title's words all appear in the other. */
    containment: number
    shared: number
}

export function compareTitles(a: string, b: string): TitleSimilarity {
    const A = titleTokens(a)
    const B = titleTokens(b)
    let shared = 0
    for (const w of A) if (B.has(w)) shared++
    const union = A.size + B.size - shared
    const smaller = Math.min(A.size, B.size)
    return {
        jaccard: union ? shared / union : 0,
        containment: smaller ? shared / smaller : 0,
        shared,
    }
}

/** "same-title", "similar-title" or null when they're unrelated. */
export function classifyMatch(original: string, candidate: string): { match: "same-title" | "similar-title"; score: number } | null {
    const s = compareTitles(original, candidate)
    if (s.jaccard >= 0.75) return { match: "same-title", score: s.jaccard }
    // Three shared words, or every word of a short title, e.g. "Claimed by the Serpent".
    const similar = (s.shared >= 3 && s.containment >= 0.6) || (s.shared >= 2 && s.containment === 1)
    if (similar) return { match: "similar-title", score: (s.jaccard + s.containment) / 2 }
    return null
}

/** The part or episode number in a title, if any: "Part 2", "Ep. 12", "Episode 3". */
export function partNumber(title: string): number | undefined {
    const m = title.match(/\b(?:part|pt|ep|episode)\.?\s*(\d{1,3})\b/i)
    return m ? Number(m[1]) : undefined
}

/** Search queries to try for a title: the clean title, then its most distinctive words. */
export function searchQueries(title: string): string[] {
    const clean = cleanTitle(title)
    const words = clean.split(" ").filter((w) => w && !STOP_WORDS.has(w))
    const queries = [clean]
    if (words.length > 3) {
        const distinctive = [...words].sort((x, y) => y.length - x.length).slice(0, 3)
        queries.push(words.filter((w) => distinctive.includes(w)).join(" "))
    }
    return [...new Set(queries.filter(Boolean))]
}

/** "1:34:29" or "14:57". */
export function formatDuration(seconds: number | null | undefined): string {
    if (seconds == null || !Number.isFinite(seconds)) return "?"
    const s = Math.round(seconds)
    const h = Math.floor(s / 3600)
    const m = Math.floor((s % 3600) / 60)
    const sec = s % 60
    const pad = (n: number) => String(n).padStart(2, "0")
    return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`
}
