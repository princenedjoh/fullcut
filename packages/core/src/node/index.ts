/**
 * @fullcut/core/node: everything in @fullcut/core plus the parts that run yt-dlp
 * (any site, YouTube search, downloading, real-length checks). Node and Electron only.
 */
import { findFullVersions as findWeb, resolveVideo as resolveWeb, type FindOptions } from "../finder.js"
import { dailymotionResolver, webSearchProviders } from "../sites.js"
import type { FindResult, Video } from "../types.js"
import { youtubeSearch, ytDlpResolver } from "./video.js"

export * from "../index.js"
export * from "./ytdlp.js"
export * from "./ffmpeg.js"
export * from "./video.js"

/** Dailymotion through its API (fast), everything else through yt-dlp. */
const nodeDefaults = (opts: FindOptions): FindOptions => ({
    ...opts,
    resolvers: opts.resolvers ?? [dailymotionResolver(opts.fetch), ytDlpResolver()],
    providers: opts.providers ?? [...webSearchProviders(opts.fetch), youtubeSearch()],
})

/** Like the web version, but reads any site and also searches YouTube. */
export const findFullVersions = (input: string | Video, opts: FindOptions = {}): Promise<FindResult> => findWeb(input, nodeDefaults(opts))
export const resolveVideo = (url: string, opts: FindOptions = {}): Promise<Video> => resolveWeb(url, nodeDefaults(opts))
