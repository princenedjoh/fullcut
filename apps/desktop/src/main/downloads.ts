import { app } from "electron"
import { randomUUID } from "node:crypto"
import { mkdir, readdir, rm, stat } from "node:fs/promises"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { download, resolveVideo, type DownloadProgress } from "@core/node"
import type { DownloadItem, DownloadRequest } from "../shared/api"
import { ffmpegPath, isReady } from "./engine"
import { getSettings, writeJson } from "./settings"

/** How many downloads run at once; the rest wait their turn. */
const MAX_ACTIVE = 3
/** Don't flood the window with progress: at most one update per item this often. */
const PROGRESS_EVERY_MS = 150

interface Job {
    item: DownloadItem
    req: DownloadRequest
    maxHeight: number | null
    outDir: string
    controller?: AbortController
    speedAvg?: number
}

const jobs = new Map<string, Job>()
const listeners = new Set<(items: DownloadItem[]) => void>()
let emitTimer: NodeJS.Timeout | null = null
let saveTimer: NodeJS.Timeout | null = null

const historyFile = () => join(app.getPath("userData"), "downloads.json")
const isActive = (s: DownloadItem["status"]) => s === "downloading" || s === "finishing"

export const listDownloads = (): DownloadItem[] => [...jobs.values()].map((j) => j.item).sort((a, b) => b.createdAt - a.createdAt)

export function onDownloadsChange(l: (items: DownloadItem[]) => void) {
    listeners.add(l)
    return () => listeners.delete(l)
}

function emit(now = false) {
    const send = () => {
        emitTimer = null
        const items = listDownloads()
        for (const l of listeners) l(items)
    }
    if (now) {
        if (emitTimer) clearTimeout(emitTimer)
        send()
    } else if (!emitTimer) emitTimer = setTimeout(send, PROGRESS_EVERY_MS)
}

/** Finished items are kept between launches so the list doesn't empty itself. */
function save() {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
        const keep = listDownloads()
            .filter((i) => i.status === "done" || i.status === "failed" || i.status === "cancelled")
            .slice(0, 200)
        try {
            writeJson(historyFile(), keep)
        } catch {
            // Not worth bothering anyone over.
        }
    }, 400)
}

export function loadHistory() {
    try {
        const items = JSON.parse(readFileSync(historyFile(), "utf8")) as DownloadItem[]
        for (const item of items) {
            if (!item?.id || !item.url) continue
            jobs.set(item.id, { item, req: { url: item.url, title: item.title }, maxHeight: null, outDir: getSettings().outDir })
        }
    } catch {
        // No history yet.
    }
}

function update(job: Job, patch: Partial<DownloadItem>, now = false) {
    Object.assign(job.item, patch)
    emit(now)
}

export function startDownload(req: DownloadRequest): DownloadItem {
    const s = getSettings()
    const item: DownloadItem = {
        id: randomUUID(),
        url: req.url,
        title: req.title?.trim() || req.url,
        thumbnail: req.thumbnail,
        duration: req.duration ?? null,
        site: req.site,
        audioOnly: s.audioOnly,
        status: "queued",
        percent: null,
        speed: null,
        eta: null,
        downloadedBytes: null,
        totalBytes: null,
        createdAt: Date.now(),
    }
    const job: Job = { item, req, maxHeight: s.maxHeight, outDir: s.outDir }
    jobs.set(item.id, job)
    emit(true)
    // Links from the browser extension come without a title, and YouTube search results
    // without a picture: read them while the download runs.
    if (!req.title || !req.thumbnail) fillDetails(job)
    pump()
    return item
}

async function fillDetails(job: Job) {
    try {
        const v = await resolveVideo(job.req.url)
        job.req.videoId ??= v.id
        update(job, { title: v.title || job.item.title, thumbnail: job.item.thumbnail ?? v.thumbnail, duration: job.item.duration ?? v.duration, site: job.item.site ?? v.site }, true)
        save()
    } catch {
        // The download itself will say what's wrong, if anything is.
    }
}

/** Start waiting downloads, up to the limit. Nothing starts until yt-dlp is in place. */
export function pump() {
    if (!isReady()) return
    let active = [...jobs.values()].filter((j) => isActive(j.item.status)).length
    const waiting = [...jobs.values()].filter((j) => j.item.status === "queued").sort((a, b) => a.item.createdAt - b.item.createdAt)
    for (const job of waiting) {
        if (active >= MAX_ACTIVE) break
        active++
        run(job)
    }
}

async function run(job: Job) {
    const controller = new AbortController()
    job.controller = controller
    job.speedAvg = undefined
    update(job, { status: "downloading", percent: null, speed: null, eta: null, error: undefined }, true)
    try {
        await mkdir(job.outDir, { recursive: true })
        const file = await download(job.req.url, {
            outDir: job.outDir,
            audioOnly: job.item.audioOnly,
            maxHeight: job.maxHeight ?? undefined,
            ffmpegPath: ffmpegPath(),
            signal: controller.signal,
            onProgress: (p) => onProgress(job, p),
        })
        const size = await stat(file).then((s) => s.size).catch(() => undefined)
        update(job, { status: "done", file, size, percent: 100, speed: null, eta: null }, true)
    } catch (e) {
        if (controller.signal.aborted) {
            update(job, { status: "cancelled", speed: null, eta: null }, true)
            tidyUp(job)
        } else {
            update(job, { status: "failed", error: friendly(e), speed: null, eta: null }, true)
        }
    } finally {
        job.controller = undefined
        save()
        pump()
    }
}

function onProgress(job: Job, p: DownloadProgress) {
    const finishing = p.stage === "Finishing up"
    // Streams arrive in small pieces, so the raw speed jumps around. Smooth it, and work
    // out the time left from the smoothed speed so it doesn't swing from seconds to hours.
    if (p.speed != null && p.speed > 0) job.speedAvg = job.speedAvg ? job.speedAvg * 0.8 + p.speed * 0.2 : p.speed
    const left = p.totalBytes != null && p.downloadedBytes != null ? p.totalBytes - p.downloadedBytes : null
    const eta = left != null && job.speedAvg ? left / job.speedAvg : p.eta
    const patch: Partial<DownloadItem> = {
        status: finishing ? "finishing" : "downloading",
        percent: p.percent ?? job.item.percent,
        speed: finishing ? null : (job.speedAvg ?? p.speed),
        eta: finishing || eta == null || eta > 86400 ? null : eta,
        downloadedBytes: p.downloadedBytes ?? job.item.downloadedBytes,
        totalBytes: p.totalBytes ?? job.item.totalBytes,
    }
    if (p.stage === "Done") return
    update(job, patch, finishing && job.item.status !== "finishing")
}

function friendly(e: unknown): string {
    const msg = e instanceof Error ? e.message : String(e)
    if (/ENOSPC/.test(msg)) return "Your disk is full."
    if (/EACCES|EPERM/.test(msg)) return "FullCut can't save to that folder. Pick another one."
    if (/ENOTFOUND|EAI_AGAIN|getaddrinfo|Unable to download webpage/i.test(msg)) return "Couldn't reach the site. Check your internet."
    return msg
}

/**
 * Remove the half-saved pieces yt-dlp leaves behind when stopped. Only files named after this video.
 * The packaged yt-dlp can write for a moment after it's told to stop, so look again shortly after.
 */
function tidyUp(job: Job) {
    for (const delay of [0, 1500, 5000]) setTimeout(() => removeLeftovers(job), delay)
}

async function removeLeftovers(job: Job) {
    const id = job.req.videoId
    if (!id || job.item.status !== "cancelled") return
    try {
        const tag = `[${id}].`
        for (const name of await readdir(job.outDir)) {
            if (!name.includes(tag)) continue
            if (/\.(part|ytdl|temp)(\b|$)|\.part-Frag\d+|\.f\d+\./.test(name)) await rm(join(job.outDir, name), { force: true })
        }
    } catch {
        // Leftovers are harmless.
    }
}

export function cancelDownload(id: string) {
    const job = jobs.get(id)
    if (!job) return
    if (job.item.status === "queued") {
        update(job, { status: "cancelled" }, true)
        save()
    } else job.controller?.abort(new Error("Cancelled"))
}

export function retryDownload(id: string) {
    const job = jobs.get(id)
    if (!job || isActive(job.item.status) || job.item.status === "queued") return
    const s = getSettings()
    job.outDir = s.outDir
    job.maxHeight = s.maxHeight
    update(job, { status: "queued", audioOnly: s.audioOnly, error: undefined, percent: null, file: undefined, size: undefined, createdAt: Date.now() }, true)
    pump()
}

export function removeDownload(id: string) {
    const job = jobs.get(id)
    if (!job) return
    job.controller?.abort(new Error("Cancelled"))
    jobs.delete(id)
    emit(true)
    save()
}

export function clearFinished() {
    for (const [id, job] of jobs) if (!isActive(job.item.status) && job.item.status !== "queued") jobs.delete(id)
    emit(true)
    save()
}

export const getDownload = (id: string) => jobs.get(id)?.item

export const hasActiveDownloads = () => [...jobs.values()].some((j) => isActive(j.item.status) || j.item.status === "queued")

/** On quit: stop everything so no yt-dlp is left running in the background. */
export function stopAll() {
    for (const job of jobs.values()) job.controller?.abort(new Error("Cancelled"))
}
