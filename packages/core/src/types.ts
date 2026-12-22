/** A video on some site. `duration` is in seconds, or null when the site doesn't say. */
export interface Video {
    id: string
    /** Short site name: "dailymotion", "youtube", "vimeo", or yt-dlp's extractor name. */
    site: string
    url: string
    title: string
    duration: number | null
    uploader?: string
    thumbnail?: string
    views?: number
}

/**
 * How close a result's title is to the original.
 * - "same-title": the same words once noise like "FULL", "Eng Sub" and "HD" is removed.
 * - "similar-title": most of the important words match. Often the same drama re-uploaded under a new name.
 */
export type Match = "same-title" | "similar-title"

export interface Candidate extends Video {
    match: Match
    /** 0 to 1, how close the title is. */
    score: number
    /** Uploads with the same length (within a few seconds), counting this one. Re-uploads of one file. */
    copies: number
    /** Part or episode number when the title has one ("Part 2", "Ep 12"). */
    part?: number
    /** True when this group includes the video you started from. */
    isOriginal?: boolean
}

export type Verdict =
    /** A longer upload of the same thing exists. */
    | "longer-found"
    /** Nothing meaningfully longer was found; what you have is likely the whole thing. */
    | "looks-complete"
    /** Searched by title only (no starting video), here are the versions by length. */
    | "listed"
    /** Nothing matched. */
    | "no-matches"

export interface SourceStatus {
    site: string
    ok: boolean
    error?: string
}

export interface FindResult {
    original: Video | null
    /** The cleaned-up title that was searched for. */
    query: string
    /** Every matching version, longest first, one entry per length. */
    candidates: Candidate[]
    /** The longest upload with the same title. */
    longest: Candidate | null
    /**
     * A longer upload under a different but close title, when there is one.
     * Often the same drama renamed; worth a look, not guaranteed.
     */
    longestSimilar: Candidate | null
    verdict: Verdict
    /** Results that look like numbered parts, in order. Empty when none. */
    parts: Candidate[]
    sources: SourceStatus[]
}

export interface SearchOptions {
    signal?: AbortSignal
    /** Only return videos at least this many seconds long, when the site can filter. */
    minDuration?: number
}

/** A site FullCut can search for other uploads. */
export interface SearchProvider {
    site: string
    search(query: string, opts?: SearchOptions): Promise<Video[]>
}

/** Something that can read a video's title and length from a link. */
export interface Resolver {
    site: string
    matches(url: string): boolean
    resolve(url: string, opts?: { signal?: AbortSignal }): Promise<Video | null>
}

export type FetchLike = typeof fetch
