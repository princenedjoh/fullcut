import { app } from "electron"
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import type { Settings } from "../shared/api"

const file = () => join(app.getPath("userData"), "settings.json")

const defaults = (): Settings => ({
    outDir: join(app.getPath("downloads"), "FullCut"),
    audioOnly: false,
    maxHeight: null,
})

let current: Settings | null = null

export function getSettings(): Settings {
    if (current) return current
    let saved: Partial<Settings> = {}
    try {
        saved = JSON.parse(readFileSync(file(), "utf8")) as Partial<Settings>
    } catch {
        // First run, or a damaged file: start from the defaults.
    }
    const d = defaults()
    current = {
        outDir: typeof saved.outDir === "string" && saved.outDir ? saved.outDir : d.outDir,
        audioOnly: typeof saved.audioOnly === "boolean" ? saved.audioOnly : d.audioOnly,
        maxHeight: typeof saved.maxHeight === "number" && saved.maxHeight > 0 ? saved.maxHeight : null,
    }
    return current
}

export function updateSettings(patch: Partial<Settings>): Settings {
    const next = { ...getSettings() }
    if (typeof patch.outDir === "string" && patch.outDir) next.outDir = patch.outDir
    if (typeof patch.audioOnly === "boolean") next.audioOnly = patch.audioOnly
    if (patch.maxHeight === null || (typeof patch.maxHeight === "number" && patch.maxHeight > 0)) next.maxHeight = patch.maxHeight
    current = next
    writeJson(file(), next)
    return next
}

/** Write through a temp file so a crash mid-write can't leave half a file. */
export function writeJson(path: string, data: unknown) {
    mkdirSync(dirname(path), { recursive: true })
    const tmp = `${path}.tmp`
    writeFileSync(tmp, JSON.stringify(data, null, 2))
    renameSync(tmp, path)
}
