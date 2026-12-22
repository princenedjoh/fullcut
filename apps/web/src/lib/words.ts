import { formatDuration } from "@fullcut/core"
import type { Candidate } from "@fullcut/core"

export { formatDuration }

const SITE_NAMES: Record<string, string> = { dailymotion: "Dailymotion", youtube: "YouTube", vimeo: "Vimeo" }
export const siteName = (site: string) => SITE_NAMES[site] ?? site.charAt(0).toUpperCase() + site.slice(1)

/** How much longer `longer` is than `shorter`, in plain words: "3× longer", "23 min longer". */
export function howMuchLonger(longer: number, shorter: number): string {
    const ratio = longer / shorter
    if (ratio >= 1.95) return `${Math.round(ratio * 2) / 2}× longer`.replace(".5×", "½×")
    const minutes = Math.round((longer - shorter) / 60)
    if (minutes >= 90) return `${Math.round(minutes / 6) / 10} hours longer`
    return `${minutes} min longer`
}

export const copiesText = (c: Candidate) => (c.copies > 1 ? `${c.copies} copies` : "1 upload")

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
