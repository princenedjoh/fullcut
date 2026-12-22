import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { isUrl } from "@core"
import type { DownloadItem, DownloadRequest, FindResult, RealLength, Settings, SetupState, Video } from "../../shared/api"
import { DownloadIcon, FolderIcon, SearchIcon } from "./icons"
import { Setup } from "./Setup"
import { FindView } from "./views/Find"
import { DownloadsView } from "./views/Downloads"
import { folderLabel } from "./format"

const api = window.fullcut

export type View = "find" | "downloads"

export interface FinderState {
    query: string
    phase: "idle" | "reading" | "searching" | "done" | "error"
    video: Video | null
    result: FindResult | null
    error: string | null
    real: { status: "idle" | "checking" | "done" | "error"; value?: RealLength; error?: string }
}

const emptyFinder: FinderState = { query: "", phase: "idle", video: null, result: null, error: null, real: { status: "idle" } }

export function App() {
    const [view, setView] = useState<View>("find")
    const [setup, setSetup] = useState<SetupState>({ status: "checking" })
    const [downloads, setDownloads] = useState<DownloadItem[]>([])
    const [settings, setSettings] = useState<Settings | null>(null)
    const [finder, setFinder] = useState<FinderState>(emptyFinder)
    const lookupRef = useRef<string | null>(null)

    /* ------------------------------------------------ finder */

    const find = useCallback(async (raw: string) => {
        const input = raw.trim()
        if (!input) return
        if (lookupRef.current) api.cancelLookup(lookupRef.current)
        const id = crypto.randomUUID()
        lookupRef.current = id
        const current = () => lookupRef.current === id
        setView("find")
        try {
            let start: string | Video = input
            if (isUrl(input)) {
                setFinder({ ...emptyFinder, query: input, phase: "reading" })
                const video = await api.resolve(id, input)
                if (!current()) return
                setFinder((f) => ({ ...f, video, phase: "searching" }))
                start = video
            } else {
                setFinder({ ...emptyFinder, query: input, phase: "searching" })
            }
            const result = await api.find(id, start)
            if (!current()) return
            setFinder((f) => ({ ...f, result, phase: "done", video: f.video ?? result.original }))
        } catch (e) {
            if (!current()) return
            setFinder((f) => ({ ...f, phase: "error", error: (e as Error).message }))
        } finally {
            if (current()) lookupRef.current = null
        }
    }, [])

    const checkRealLength = useCallback(async () => {
        const url = finder.video?.url
        if (!url) return
        setFinder((f) => ({ ...f, real: { status: "checking" } }))
        try {
            const value = await api.realLength(url)
            setFinder((f) => (f.video?.url === url ? { ...f, real: { status: "done", value } } : f))
        } catch (e) {
            setFinder((f) => (f.video?.url === url ? { ...f, real: { status: "error", error: (e as Error).message } } : f))
        }
    }, [finder.video?.url])

    const startDownload = useCallback((req: DownloadRequest) => {
        api.downloads.start(req).catch(() => {})
    }, [])

    const readyRef = useRef(false)
    const queuedFind = useRef<string | null>(null)
    const findWhenReady = useCallback(
        (q: string) => {
            if (readyRef.current) find(q)
            else {
                queuedFind.current = q
                setView("find")
                setFinder({ ...emptyFinder, query: q })
            }
        },
        [find],
    )

    /* ------------------------------------------------ wiring */

    useEffect(() => {
        api.setup.state().then(setSetup)
        api.downloads.list().then(setDownloads)
        api.settings.get().then(setSettings)
        const offs = [
            api.setup.onChange(setSetup),
            api.downloads.onChange(setDownloads),
            api.onLink((a) => {
                if (a.kind === "find") findWhenReady(a.url)
                else setView("downloads")
            }),
        ]
        api.ready()
        return () => offs.forEach((off) => off())
    }, [findWhenReady])

    const ready = setup.status === "ready"

    // A link from the browser that arrives during first-run setup runs once we're ready.
    useEffect(() => {
        readyRef.current = ready
        if (ready && queuedFind.current) {
            const q = queuedFind.current
            queuedFind.current = null
            find(q)
        }
    }, [ready, find])

    const active = useMemo(() => downloads.filter((d) => d.status === "downloading" || d.status === "finishing" || d.status === "queued").length, [downloads])

    // Keyboard: ⌘1 / ⌘2 to switch, like any Mac app with a sidebar.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (!(e.metaKey || e.ctrlKey)) return
            if (e.key === "1") setView("find")
            if (e.key === "2") setView("downloads")
        }
        window.addEventListener("keydown", onKey)
        return () => window.removeEventListener("keydown", onKey)
    }, [])

    return (
        <div className="app">
            <aside className="sidebar">
                <div className="sidebar-drag" />
                <nav className="nav" aria-label="Sections">
                    <button className="nav-item" aria-current={view === "find" ? "page" : undefined} onClick={() => setView("find")}>
                        <SearchIcon size={15} />
                        <span>Find</span>
                    </button>
                    <button className="nav-item" aria-current={view === "downloads" ? "page" : undefined} onClick={() => setView("downloads")}>
                        <DownloadIcon size={15} />
                        <span>Downloads</span>
                        {active > 0 && <span className="nav-badge">{active}</span>}
                    </button>
                </nav>
                {settings && (
                    <button className="sidebar-folder" onClick={() => api.settings.openFolder()} title="Open the downloads folder">
                        <FolderIcon size={14} />
                        <span>{folderLabel(settings.outDir)}</span>
                    </button>
                )}
            </aside>

            <main className="content">
                {view === "find" ? (
                    <FindView
                        state={finder}
                        ready={ready}
                        downloads={downloads}
                        onFind={findWhenReady}
                        onQueryChange={(query) => setFinder((f) => ({ ...f, query }))}
                        onCheckRealLength={checkRealLength}
                        onDownload={startDownload}
                        onShowDownloads={() => setView("downloads")}
                    />
                ) : (
                    <DownloadsView items={downloads} settings={settings} onSettings={setSettings} onFind={() => setView("find")} />
                )}
            </main>

            {!ready && <Setup state={setup} />}
        </div>
    )
}
