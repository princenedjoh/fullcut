/**
 * The contract between the main process and the window. The preload script
 * exposes `window.fullcut` with exactly this shape; nothing else crosses over.
 */
import type { FindResult, Video } from "@core"

export type { Candidate, FindResult, Video } from "@core"

/** Getting yt-dlp (the download helper) in place on first run. */
export type SetupState =
    | { status: "checking" }
    | { status: "installing"; received: number; total: number | null }
    | { status: "ready"; version: string | null }
    | { status: "error"; message: string }

export interface RealLength {
    seconds: number
    method: "stream" | "site"
    pieces?: number
}

export interface Settings {
    /** Folder downloads are saved into. */
    outDir: string
    /** Save sound only, as MP3. */
    audioOnly: boolean
    /** Highest video height, or null for the best there is. */
    maxHeight: number | null
}

export type DownloadStatus = "queued" | "downloading" | "finishing" | "done" | "failed" | "cancelled"

export interface DownloadItem {
    id: string
    url: string
    title: string
    thumbnail?: string
    duration?: number | null
    site?: string
    audioOnly: boolean
    status: DownloadStatus
    percent: number | null
    speed: number | null
    eta: number | null
    downloadedBytes: number | null
    totalBytes: number | null
    /** Saved file, once done. */
    file?: string
    /** Saved file's size in bytes, once done. */
    size?: number
    error?: string
    createdAt: number
}

export interface DownloadRequest {
    url: string
    title?: string
    thumbnail?: string
    duration?: number | null
    site?: string
    /** The site's id for the video, used to tidy up half-saved files after a cancel. */
    videoId?: string
}

/** What a fullcut:// link asked for. */
export interface LinkAction {
    kind: "find" | "download"
    url: string
}

export interface FullCutApi {
    platform: "darwin" | "win32" | "linux" | (string & {})
    setup: {
        state(): Promise<SetupState>
        retry(): Promise<void>
        onChange(cb: (s: SetupState) => void): () => void
    }
    /** Read a link's title and length. `lookupId` lets a newer lookup cancel this one. */
    resolve(lookupId: string, url: string): Promise<Video>
    /** Find every upload of a video (or a title), longest first. */
    find(lookupId: string, input: string | Video): Promise<FindResult>
    cancelLookup(lookupId: string): Promise<void>
    realLength(url: string): Promise<RealLength>
    downloads: {
        list(): Promise<DownloadItem[]>
        start(req: DownloadRequest): Promise<DownloadItem>
        cancel(id: string): Promise<void>
        retry(id: string): Promise<void>
        remove(id: string): Promise<void>
        clearFinished(): Promise<void>
        showInFolder(id: string): Promise<void>
        open(id: string): Promise<void>
        onChange(cb: (items: DownloadItem[]) => void): () => void
    }
    settings: {
        get(): Promise<Settings>
        set(patch: Partial<Settings>): Promise<Settings>
        chooseFolder(): Promise<Settings>
        openFolder(): Promise<void>
    }
    openExternal(url: string): Promise<void>
    /** fullcut:// links, from the browser extension. Call `ready()` once you're listening. */
    onLink(cb: (a: LinkAction) => void): () => void
    ready(): void
}

/** Every invoke answers with this, so errors reach the window as plain sentences. */
export type Reply<T> = { ok: true; value: T } | { ok: false; error: string; cancelled?: boolean }
