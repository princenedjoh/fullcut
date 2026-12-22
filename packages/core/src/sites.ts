import type { FetchLike, Resolver, SearchOptions, SearchProvider, Video } from "./types.js"

/* ------------------------------------------------------------------ Dailymotion */

const DM_API = "https://api.dailymotion.com"
const DM_FIELDS = "id,title,duration,owner.screenname,thumbnail_360_url,url,views_total"

interface DmVideo {
    id: string
    title: string
    duration: number
    "owner.screenname"?: string
    thumbnail_360_url?: string
    url?: string
    views_total?: number
}

const dmToVideo = (v: DmVideo): Video => ({
    id: v.id,
    site: "dailymotion",
    url: v.url || `https://www.dailymotion.com/video/${v.id}`,
    title: v.title,
    duration: typeof v.duration === "number" ? v.duration : null,
    uploader: v["owner.screenname"],
    thumbnail: v.thumbnail_360_url,
    views: v.views_total,
})

/** The Dailymotion video id in a link, or null. Handles dailymotion.com/video/ID and dai.ly/ID. */
export function dailymotionId(url: string): string | null {
    const m = url.match(/(?:dailymotion\.com\/(?:embed\/)?video\/|dai\.ly\/)([a-z0-9]+)/i)
    return m ? m[1] : null
}

async function getJson<T>(fetchFn: FetchLike, url: string, signal?: AbortSignal): Promise<T> {
    const res = await fetchFn(url, { signal, headers: { accept: "application/json" } })
    if (!res.ok) throw new Error(`${new URL(url).hostname} answered ${res.status}`)
    return (await res.json()) as T
}

export function dailymotionResolver(fetchFn: FetchLike = fetch): Resolver {
    return {
        site: "dailymotion",
        matches: (url) => dailymotionId(url) != null,
        async resolve(url, opts) {
            const id = dailymotionId(url)
            if (!id) return null
            const v = await getJson<DmVideo>(fetchFn, `${DM_API}/video/${id}?fields=${DM_FIELDS}`, opts?.signal)
            return dmToVideo(v)
        },
    }
}

/** Searches Dailymotion's public API. Works in browsers too (it allows any origin). */
export function dailymotionSearch(fetchFn: FetchLike = fetch, pages = 2): SearchProvider {
    return {
        site: "dailymotion",
        async search(query: string, opts?: SearchOptions) {
            const out: Video[] = []
            for (let page = 1; page <= pages; page++) {
                const params = new URLSearchParams({ search: query, fields: DM_FIELDS, limit: "100", page: String(page) })
                // longer_than is in minutes.
                if (opts?.minDuration) params.set("longer_than", String(Math.max(1, Math.floor(opts.minDuration / 60))))
                const data = await getJson<{ list: DmVideo[]; has_more: boolean }>(fetchFn, `${DM_API}/videos?${params}`, opts?.signal)
                out.push(...data.list.map(dmToVideo))
                if (!data.has_more) break
            }
            return out
        },
    }
}

/* ------------------------------------------------------------------ oEmbed (title only) */

interface OEmbed {
    title?: string
    author_name?: string
    thumbnail_url?: string
    duration?: number
}

/**
 * Reads a title (and length when the site gives one) from a site's oEmbed endpoint.
 * Used where we can't run yt-dlp, e.g. on the website and in the extension.
 */
function oembedResolver(site: string, test: RegExp, endpoint: (url: string) => string, idOf: (url: string) => string, fetchFn: FetchLike): Resolver {
    return {
        site,
        matches: (url) => test.test(url),
        async resolve(url, opts) {
            const data = await getJson<OEmbed>(fetchFn, endpoint(url), opts?.signal)
            if (!data.title) return null
            return {
                id: idOf(url),
                site,
                url,
                title: data.title,
                duration: typeof data.duration === "number" ? data.duration : null,
                uploader: data.author_name,
                thumbnail: data.thumbnail_url,
            }
        },
    }
}

export function youtubeId(url: string): string | null {
    const m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/)
    return m ? m[1] : null
}

export const youtubeOEmbed = (fetchFn: FetchLike = fetch) =>
    oembedResolver(
        "youtube",
        /(?:youtube\.com|youtu\.be)\//,
        (url) => `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`,
        (url) => youtubeId(url) ?? url,
        fetchFn,
    )

export const vimeoOEmbed = (fetchFn: FetchLike = fetch) =>
    oembedResolver(
        "vimeo",
        /vimeo\.com\/\d+/,
        (url) => `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(url)}`,
        (url) => url.match(/vimeo\.com\/(\d+)/)?.[1] ?? url,
        fetchFn,
    )

/** Resolvers that only need fetch, so they work anywhere (browser, server, extension). */
export const webResolvers = (fetchFn: FetchLike = fetch): Resolver[] => [dailymotionResolver(fetchFn), youtubeOEmbed(fetchFn), vimeoOEmbed(fetchFn)]

/** Search providers that only need fetch. */
export const webSearchProviders = (fetchFn: FetchLike = fetch): SearchProvider[] => [dailymotionSearch(fetchFn)]

export const isUrl = (s: string) => /^https?:\/\//i.test(s.trim())
