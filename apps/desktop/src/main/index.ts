import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, session, shell, type MenuItemConstructorOptions } from "electron"
import { join } from "node:path"
import { existsSync, mkdirSync } from "node:fs"
import { findFullVersions, realLength, resolveVideo } from "@core/node"
import type { DownloadRequest, LinkAction, Reply, Settings, Video } from "../shared/api"
import { isReady, onSetupChange, setupState, startSetup } from "./engine"
import {
    cancelDownload,
    clearFinished,
    getDownload,
    listDownloads,
    loadHistory,
    onDownloadsChange,
    pump,
    removeDownload,
    retryDownload,
    startDownload,
    stopAll,
} from "./downloads"
import { isWebUrl, linkInArgs, parseLink, PROTOCOL } from "./links"
import { getSettings, updateSettings } from "./settings"

const isMac = process.platform === "darwin"

// For screenshots and testing only: FULLCUT_THEME=dark|light overrides the system look.
if (process.env.FULLCUT_THEME === "dark" || process.env.FULLCUT_THEME === "light") nativeTheme.themeSource = process.env.FULLCUT_THEME

/* ---------------------------------------------------------------- one window, one app */

if (!app.requestSingleInstanceLock()) {
    app.quit()
    process.exit(0)
}

// The installed app answers fullcut:// links. A dev build leaves the system's choice alone.
if (app.isPackaged) app.setAsDefaultProtocolClient(PROTOCOL)

let win: BrowserWindow | null = null
let rendererReady = false
const pendingLinks: LinkAction[] = []

function handleLink(raw: string | undefined) {
    if (!raw) return
    const action = parseLink(raw)
    if (!action) return
    // Downloads start here, so they begin even before the window is listening.
    if (action.kind === "download") startDownload({ url: action.url })
    if (rendererReady && win) win.webContents.send("link", action)
    else pendingLinks.push(action)
    showWindow()
}

function showWindow() {
    if (!win) {
        if (app.isReady()) createWindow()
        return
    }
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
}

// macOS delivers links as an event, also on first launch, so listen before "ready".
app.on("open-url", (event, url) => {
    event.preventDefault()
    if (app.isReady()) handleLink(url)
    else app.once("ready", () => setImmediate(() => handleLink(url)))
})

// Windows and Linux start a second copy with the link as an argument; it hands over and quits.
app.on("second-instance", (_event, argv) => {
    const link = linkInArgs(argv)
    if (link) handleLink(link)
    else showWindow()
})

function createWindow() {
    const dark = nativeTheme.shouldUseDarkColors
    rendererReady = false
    win = new BrowserWindow({
        width: 1060,
        height: 760,
        minWidth: 780,
        minHeight: 560,
        show: false,
        title: "FullCut",
        ...(isMac
            ? { titleBarStyle: "hiddenInset" as const, trafficLightPosition: { x: 18, y: 19 }, vibrancy: "sidebar" as const, visualEffectState: "followWindow" as const, backgroundColor: "#00000000" }
            : { backgroundColor: dark ? "#0E0E0F" : "#FAFAF8", autoHideMenuBar: true }),
        ...(process.platform === "linux" ? { icon: join(__dirname, "../../resources/icon.png") } : {}),
        webPreferences: {
            preload: join(__dirname, "../preload/index.js"),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            webSecurity: true,
            spellcheck: false,
        },
    })

    win.once("ready-to-show", () => win?.show())
    win.on("closed", () => {
        win = null
        rendererReady = false
    })

    // The window only ever shows our own page. Links go to the real browser.
    win.webContents.setWindowOpenHandler(({ url }) => {
        if (isWebUrl(url)) shell.openExternal(url)
        return { action: "deny" }
    })
    win.webContents.on("will-navigate", (event, url) => {
        if (url !== win?.webContents.getURL()) event.preventDefault()
    })

    if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
    else win.loadFile(join(__dirname, "../renderer/index.html"))

    if (process.env.FULLCUT_PRINT_WINDOW_ID) win.once("ready-to-show", () => console.log(`FULLCUT_WINDOW ${win?.getMediaSourceId()}`))
}

/* ---------------------------------------------------------------- talking to the window */

const lookups = new Map<string, AbortController>()

/** Wrap a handler so errors arrive as plain sentences, and cancels as cancels. */
function handle<A extends unknown[], T>(channel: string, fn: (...args: A) => Promise<T> | T) {
    ipcMain.handle(channel, async (event, ...args): Promise<Reply<T>> => {
        if (event.senderFrame?.url && !isOwnPage(event.senderFrame.url)) return { ok: false, error: "Not allowed." }
        try {
            return { ok: true, value: await fn(...(args as A)) }
        } catch (e) {
            const cancelled = (e instanceof Error && (e.name === "AbortError" || e.message === "Cancelled")) || e === "Cancelled"
            return { ok: false, error: e instanceof Error ? e.message : String(e), cancelled }
        }
    })
}

const isOwnPage = (url: string) =>
    url.startsWith("file://") || (!!process.env.ELECTRON_RENDERER_URL && url.startsWith(process.env.ELECTRON_RENDERER_URL))

function lookup(id: string) {
    lookups.get(id)?.abort()
    const c = new AbortController()
    lookups.set(id, c)
    return c
}

const needReady = () => {
    if (!isReady()) throw new Error("FullCut is still getting ready.")
}

function registerIpc() {
    handle("setup:state", () => setupState())
    handle("setup:retry", () => startSetup())

    handle("resolve", async (id: string, url: string) => {
        needReady()
        if (!isWebUrl(url)) throw new Error("That doesn't look like a link.")
        const c = lookup(id)
        try {
            return await resolveVideo(url.trim(), { signal: c.signal })
        } finally {
            if (lookups.get(id) === c) lookups.delete(id)
        }
    })
    handle("find", async (id: string, input: string | Video) => {
        needReady()
        if (typeof input === "string" ? !input.trim() : !input?.title) throw new Error("Paste a link or type a title.")
        const c = lookup(id)
        try {
            return await findFullVersions(typeof input === "string" ? input.trim() : input, { signal: c.signal })
        } finally {
            if (lookups.get(id) === c) lookups.delete(id)
        }
    })
    handle("lookup:cancel", (id: string) => {
        lookups.get(id)?.abort(new Error("Cancelled"))
        lookups.delete(id)
    })
    handle("realLength", (url: string) => {
        needReady()
        if (!isWebUrl(url)) throw new Error("That doesn't look like a link.")
        return realLength(url)
    })

    handle("downloads:list", () => listDownloads())
    handle("downloads:start", (req: DownloadRequest) => {
        if (!req || !isWebUrl(req.url)) throw new Error("That doesn't look like a link.")
        return startDownload({
            url: req.url,
            title: typeof req.title === "string" ? req.title.slice(0, 500) : undefined,
            thumbnail: isWebUrl(req.thumbnail) ? req.thumbnail : undefined,
            duration: typeof req.duration === "number" ? req.duration : null,
            site: typeof req.site === "string" ? req.site.slice(0, 60) : undefined,
            videoId: typeof req.videoId === "string" && /^[\w-]{1,64}$/.test(req.videoId) ? req.videoId : undefined,
        })
    })
    handle("downloads:cancel", (id: string) => cancelDownload(id))
    handle("downloads:retry", (id: string) => retryDownload(id))
    handle("downloads:remove", (id: string) => removeDownload(id))
    handle("downloads:clear", () => clearFinished())
    handle("downloads:show", (id: string) => {
        const file = getDownload(id)?.file
        if (!file || !existsSync(file)) throw new Error("That file isn't there anymore.")
        shell.showItemInFolder(file)
    })
    handle("downloads:open", async (id: string) => {
        const file = getDownload(id)?.file
        if (!file || !existsSync(file)) throw new Error("That file isn't there anymore.")
        const err = await shell.openPath(file)
        if (err) throw new Error(err)
    })

    handle("settings:get", () => getSettings())
    handle("settings:set", (patch: Partial<Settings>) => updateSettings(patch ?? {}))
    handle("settings:choose", async () => {
        const current = getSettings()
        const opts = { title: "Save downloads to", defaultPath: current.outDir, buttonLabel: "Use this folder", properties: ["openDirectory", "createDirectory"] as ("openDirectory" | "createDirectory")[] }
        const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
        if (r.canceled || !r.filePaths[0]) return current
        return updateSettings({ outDir: r.filePaths[0] })
    })
    handle("settings:open", async () => {
        const dir = getSettings().outDir
        mkdirSync(dir, { recursive: true })
        const err = await shell.openPath(dir)
        if (err) throw new Error(err)
    })

    handle("openExternal", async (url: string) => {
        if (!isWebUrl(url)) throw new Error("That doesn't look like a link.")
        await shell.openExternal(url)
    })

    ipcMain.on("renderer:ready", (event) => {
        if (!win || event.sender !== win.webContents) return
        rendererReady = true
        for (const a of pendingLinks.splice(0)) win.webContents.send("link", a)
    })

    onSetupChange((s) => {
        win?.webContents.send("setup", s)
        if (s.status === "ready") pump()
    })
    onDownloadsChange((items) => win?.webContents.send("downloads", items))
}

/* ---------------------------------------------------------------- menu */

function buildMenu() {
    const template: MenuItemConstructorOptions[] = [
        ...(isMac ? [{ role: "appMenu" as const }] : [{ role: "fileMenu" as const }]),
        { role: "editMenu" },
        {
            label: "View",
            submenu: [
                ...(app.isPackaged ? [] : [{ role: "reload" as const }, { role: "toggleDevTools" as const }, { type: "separator" as const }]),
                { role: "resetZoom" },
                { role: "zoomIn" },
                { role: "zoomOut" },
                { type: "separator" },
                { role: "togglefullscreen" },
            ],
        },
        { role: "windowMenu" },
        {
            role: "help",
            submenu: [{ label: "FullCut on GitHub", click: () => shell.openExternal("https://github.com/princenedjoh/fullcut") }],
        },
    ]
    Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

/* ---------------------------------------------------------------- start */

app.whenReady().then(() => {
    // No camera, microphone, notifications or anything else for web content.
    session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false))

    buildMenu()
    loadHistory()
    registerIpc()
    createWindow()
    startSetup()

    // Windows and Linux: the link that launched us.
    handleLink(linkInArgs(process.argv))

    app.on("activate", () => {
        if (!win) createWindow()
        else showWindow()
    })
})

app.on("window-all-closed", () => {
    if (!isMac) app.quit()
})

app.on("before-quit", () => stopAll())
