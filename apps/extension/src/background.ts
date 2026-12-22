/**
 * Background worker: checks video pages for a longer upload, keeps results, sets the toolbar badge.
 * A service worker in Chrome, an event page in Firefox. Either can be stopped when idle, so anything
 * worth keeping goes to storage.local and the rest is rebuilt on demand.
 */
import { findFullVersions, resolveVideo, searchQueries, youtubeId } from "@fullcut/core"
import type { FetchLike, FindResult, Video } from "@fullcut/core"
import { keyFor, longerVersion, videoPageKey } from "./shared"
import type { Job, Message, PageVideo, TabState } from "./shared"

const CACHE_HOURS = 12
const CACHE_MAX = 200
const GREEN = "#1F9D55"
const GREY = "#8A8A8E"

const jobs = new Map<string, Job>()
const running = new Map<string, Promise<Job>>()
/** Which video each tab shows. */
const tabKeys = new Map<number, string>()

/* ------------------------------------------------------------------ cache */

interface Cached {
    result: FindResult
    input: string
    at: number
}

async function readCache(key: string): Promise<Cached | null> {
    try {
        const got = await chrome.storage.local.get(`c:${key}`)
        const c = got[`c:${key}`] as Cached | undefined
        if (c && Date.now() - c.at < CACHE_HOURS * 3600_000) return c
    } catch {}
    return null
}

async function writeCache(key: string, input: string, result: FindResult) {
    try {
        await chrome.storage.local.set({ [`c:${key}`]: { result, input, at: Date.now() } satisfies Cached })
        const all = await chrome.storage.local.get(null)
        const keys = Object.keys(all).filter((k) => k.startsWith("c:"))
        if (keys.length > CACHE_MAX) {
            const oldest = keys.sort((a, b) => (all[a] as Cached).at - (all[b] as Cached).at).slice(0, keys.length - CACHE_MAX)
            await chrome.storage.local.remove(oldest)
        }
    } catch {}
}

/* ------------------------------------------------------------------ checks */

/** A fetch that counts Dailymotion searches as they finish, so we can show real progress. */
function countingFetch(job: Job): FetchLike {
    let started = 0
    return (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url
        const isSearch = /api\.dailymotion\.com\/videos\?/.test(url)
        if (isSearch) {
            started++
            if (started > job.total) job.total = started
            changed(job)
        }
        try {
            return await fetch(input, init)
        } finally {
            if (isSearch) {
                job.done++
                changed(job)
            }
        }
    }) as FetchLike
}

function startJob(key: string, input: string, pageVideo?: Video): Promise<Job> {
    const existing = running.get(key)
    if (existing) return existing

    const job: Job = { key, input, status: "checking", stage: "reading", done: 0, total: 0, at: Date.now() }
    jobs.set(key, job)
    changed(job)

    const run = (async () => {
        try {
            const cached = await readCache(key)
            // A cached YouTube result without a length is worth redoing once the page tells us the length.
            if (cached && !(pageVideo?.duration && !cached.result.original?.duration)) {
                Object.assign(job, { status: "done", result: cached.result, at: cached.at })
                return job
            }
            const fetchFn = countingFetch(job)
            let video: Video | undefined = pageVideo
            if (!video && /^https?:\/\//i.test(input)) video = await resolveVideo(input.trim(), { fetch: fetchFn })
            const title = video?.title ?? input
            job.title = video?.title
            job.duration = video?.duration ?? null
            job.stage = "searching"
            job.total = searchQueries(title).length * (video?.duration ? 2 : 1)
            changed(job)

            const result = await findFullVersions(video ?? input, { fetch: fetchFn })
            Object.assign(job, { status: "done", result, done: job.total, at: Date.now() })
            await writeCache(key, input, result)
        } catch (e) {
            Object.assign(job, { status: "error", error: e instanceof Error ? e.message : String(e) })
        } finally {
            running.delete(key)
            changed(job)
        }
        return job
    })()
    running.set(key, run)
    return run
}

/** Start a check for a tab's video, unless one is done or under way. */
function ensureJob(key: string, url: string, pageVideo?: PageVideo) {
    const known = jobs.get(key)
    const wantsLength = !!pageVideo?.duration && known?.status === "done" && !known.result?.original?.duration
    if (known && known.status !== "error" && !wantsLength) return known
    if (wantsLength) jobs.delete(key)
    let video: Video | undefined
    if (pageVideo?.title && key.startsWith("youtube:")) {
        const id = youtubeId(url) ?? key.slice(8)
        video = { id, site: "youtube", url: `https://www.youtube.com/watch?v=${id}`, title: pageVideo.title, duration: pageVideo.duration }
    }
    void startJob(key, url, video)
    return jobs.get(key)!
}

/* ------------------------------------------------------------------ badge and pages */

function changed(job: Job) {
    for (const [tabId, key] of tabKeys) {
        if (key !== job.key) continue
        paintBadge(tabId, job)
        if (job.status !== "checking") chrome.tabs.sendMessage(tabId, { type: "job", job }).catch(() => {})
    }
}

function paintBadge(tabId: number, job: Job | null) {
    let text = ""
    let color = GREEN
    if (job?.status === "checking") {
        text = "…"
        color = GREY
    } else if (job?.status === "done") {
        text = longerVersion(job.result)?.badge ?? ""
    }
    chrome.action.setBadgeText({ tabId, text }).catch(() => {})
    if (text) {
        chrome.action.setBadgeBackgroundColor({ tabId, color }).catch(() => {})
        chrome.action.setBadgeTextColor?.({ tabId, color: "#FFFFFF" })?.catch?.(() => {})
    }
    const lv = job?.status === "done" ? longerVersion(job.result) : null
    chrome.action.setTitle({ tabId, title: lv ? `FullCut: there's a longer version (${lv.phrase})` : "FullCut" }).catch(() => {})
}

function watchTab(tabId: number, url: string | undefined) {
    const key = videoPageKey(url)
    if (!key) {
        tabKeys.delete(tabId)
        paintBadge(tabId, null)
        return
    }
    tabKeys.set(tabId, key)
    // YouTube pages tell us the length themselves (see content.ts); Dailymotion we can read right away.
    if (key.startsWith("dailymotion:")) paintBadge(tabId, ensureJob(key, url!))
    else paintBadge(tabId, jobs.get(key) ?? null)
}

chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
    if (info.url || info.status === "complete") watchTab(tabId, info.url ?? tab.url)
})
chrome.tabs.onRemoved.addListener((tabId) => tabKeys.delete(tabId))

/* ------------------------------------------------------------------ messages */

async function tabState(tabId: number): Promise<TabState> {
    const tab = await chrome.tabs.get(tabId).catch(() => null)
    const url = tab?.url ?? null
    const key = videoPageKey(url)
    if (!url || !key) return { url, supported: false, job: null }
    tabKeys.set(tabId, key)
    // A YouTube page that hasn't reported its length gets a title-only check.
    const job = ensureJob(key, url)
    paintBadge(tabId, job)
    return { url, supported: true, job }
}

chrome.runtime.onMessage.addListener((msg: Message, sender, reply) => {
    const answer = async (): Promise<unknown> => {
        switch (msg.type) {
            case "tab-state":
                return tabState(msg.tabId)
            case "find": {
                const input = msg.input.trim()
                const key = keyFor(input)
                const known = jobs.get(key)
                if (known && known.status !== "error") return known
                void startJob(key, input)
                return jobs.get(key)
            }
            case "job":
                return jobs.get(msg.key) ?? null
            case "retry": {
                const known = jobs.get(msg.key)
                if (!known || known.status === "checking") return known ?? null
                jobs.delete(msg.key)
                await chrome.storage.local.remove(`c:${msg.key}`).catch(() => {})
                void startJob(msg.key, known.input)
                return jobs.get(msg.key)
            }
            case "page": {
                const tabId = sender.tab?.id
                const key = videoPageKey(msg.url)
                if (tabId == null || !key) return null
                tabKeys.set(tabId, key)
                const job = ensureJob(key, msg.url, msg.video)
                paintBadge(tabId, job)
                return job
            }
        }
    }
    answer().then(reply, (e) => reply({ error: String(e) }))
    return true
})
