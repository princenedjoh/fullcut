import { formatDuration } from "@core"

export { formatDuration }

const SITE_NAMES: Record<string, string> = {
    dailymotion: "Dailymotion",
    youtube: "YouTube",
    vimeo: "Vimeo",
    tiktok: "TikTok",
    facebook: "Facebook",
    instagram: "Instagram",
    twitter: "X",
    bilibili: "Bilibili",
    ok: "OK.ru",
    vk: "VK",
}

export const siteName = (site?: string) => {
    if (!site) return "the web"
    return SITE_NAMES[site] ?? site.charAt(0).toUpperCase() + site.slice(1)
}

export function formatBytes(n: number | null | undefined): string {
    if (n == null || !Number.isFinite(n)) return ""
    if (n < 1000) return `${n} B`
    const units = ["KB", "MB", "GB", "TB"]
    let v = n
    let i = -1
    do {
        v /= 1000
        i++
    } while (v >= 1000 && i < units.length - 1)
    return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`
}

export const formatSpeed = (bps: number | null | undefined) => (bps ? `${formatBytes(bps)}/s` : "")

export function formatTimeLeft(sec: number | null | undefined): string {
    if (sec == null || !Number.isFinite(sec)) return ""
    if (sec < 5) return "a few seconds left"
    if (sec < 60) return `${Math.round(sec)} sec left`
    return `${formatDuration(sec)} left`
}

/** "3× longer" when it's a lot longer, "23:23 longer" when it's a bit. */
export function howMuchLonger(longer: number, shorter: number): string {
    const ratio = longer / shorter
    if (ratio >= 1.8) {
        const r = Math.round(ratio * 10) / 10
        return `${Number.isInteger(r) ? r : r.toFixed(1)}× longer`
    }
    return `${formatDuration(longer - shorter)} longer`
}

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export const folderLabel = (dir: string) => {
    const home = dir.match(/^(\/Users\/[^/]+|\/home\/[^/]+|[A-Za-z]:\\Users\\[^\\]+)/)?.[0]
    return home ? `~${dir.slice(home.length)}` : dir
}

export const revealLabel = (platform: string) =>
    platform === "darwin" ? "Show in Finder" : platform === "win32" ? "Show in Explorer" : "Show in folder"
