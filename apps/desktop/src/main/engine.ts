import { existsSync, statSync } from "node:fs"
import ffmpegStatic from "ffmpeg-static"
import { findYtDlp, installYtDlp, managedYtDlpPath, ytDlpVersion } from "@core/node"
import type { SetupState } from "../shared/api"

/* ---------------------------------------------------------------- yt-dlp setup */

let state: SetupState = { status: "checking" }
const listeners = new Set<(s: SetupState) => void>()
let running: Promise<void> | null = null

const setState = (s: SetupState) => {
    state = s
    for (const l of listeners) l(s)
}

export const setupState = () => state
export const onSetupChange = (l: (s: SetupState) => void) => {
    listeners.add(l)
    return () => listeners.delete(l)
}
export const isReady = () => state.status === "ready"

/** Sites change often and yt-dlp keeps up, so refresh our own copy once a week. */
const STALE_MS = 7 * 24 * 60 * 60 * 1000

/** Find yt-dlp, or download it with visible progress. Safe to call again after an error. */
export function startSetup(): Promise<void> {
    if (running) return running
    running = (async () => {
        setState({ status: "checking" })
        const bin = await findYtDlp()
        if (!bin) {
            setState({ status: "installing", received: 0, total: null })
            let last = 0
            await installYtDlp({
                onProgress: ({ received, total }) => {
                    const now = Date.now()
                    if (now - last < 80 && received !== total) return
                    last = now
                    setState({ status: "installing", received, total })
                },
            })
        }
        // Ready as soon as it's there; asking its version can take a few seconds.
        setState({ status: "ready", version: null })
        ytDlpVersion()
            .then((version) => version && isReady() && setState({ status: "ready", version }))
            .catch(() => {})
        if (bin === managedYtDlpPath()) refreshInBackground(bin)
    })()
        .catch((e: unknown) => {
            const why = e instanceof Error ? e.message : String(e)
            setState({ status: "error", message: why })
        })
        .finally(() => {
            running = null
        })
    return running
}

function refreshInBackground(bin: string) {
    try {
        if (Date.now() - statSync(bin).mtimeMs < STALE_MS) return
    } catch {
        return
    }
    // Replaced atomically, so anything running keeps working. Failing quietly is fine.
    installYtDlp()
        .then(() => ytDlpVersion())
        .then((version) => isReady() && setState({ status: "ready", version }))
        .catch(() => {})
}

/* ---------------------------------------------------------------- ffmpeg */

/**
 * The ffmpeg we ship (ffmpeg-static). In a packaged app it sits outside the asar
 * archive, because programs can't be run from inside one.
 */
export function ffmpegPath(): string | undefined {
    const p = ffmpegStatic as unknown as string | null
    if (!p) return undefined
    const unpacked = p.replace(/app\.asar([\\/])/, "app.asar.unpacked$1")
    if (existsSync(unpacked)) return unpacked
    return existsSync(p) ? p : undefined
}
