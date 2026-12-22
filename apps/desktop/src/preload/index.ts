/**
 * The only bridge between the window and the rest of the computer. The page gets
 * `window.fullcut` and nothing else: no Node, no ipcRenderer, no file access.
 */
import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron"
import type { DownloadItem, FullCutApi, LinkAction, Reply, SetupState } from "../shared/api"

class CancelledError extends Error {
    name = "CancelledError"
}

async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
    const r = (await ipcRenderer.invoke(channel, ...args)) as Reply<T>
    if (r.ok) return r.value
    throw r.cancelled ? new CancelledError(r.error) : new Error(r.error)
}

function listen<T>(channel: string, cb: (value: T) => void) {
    const fn = (_e: IpcRendererEvent, value: T) => cb(value)
    ipcRenderer.on(channel, fn)
    return () => {
        ipcRenderer.removeListener(channel, fn)
    }
}

const api: FullCutApi = {
    platform: process.platform,
    setup: {
        state: () => call<SetupState>("setup:state"),
        retry: () => call("setup:retry"),
        onChange: (cb) => listen<SetupState>("setup", cb),
    },
    resolve: (lookupId, url) => call("resolve", lookupId, url),
    find: (lookupId, input) => call("find", lookupId, input),
    cancelLookup: (lookupId) => call("lookup:cancel", lookupId),
    realLength: (url) => call("realLength", url),
    downloads: {
        list: () => call("downloads:list"),
        start: (req) => call("downloads:start", req),
        cancel: (id) => call("downloads:cancel", id),
        retry: (id) => call("downloads:retry", id),
        remove: (id) => call("downloads:remove", id),
        clearFinished: () => call("downloads:clear"),
        showInFolder: (id) => call("downloads:show", id),
        open: (id) => call("downloads:open", id),
        onChange: (cb) => listen<DownloadItem[]>("downloads", cb),
    },
    settings: {
        get: () => call("settings:get"),
        set: (patch) => call("settings:set", patch),
        chooseFolder: () => call("settings:choose"),
        openFolder: () => call("settings:open"),
    },
    openExternal: (url) => call("openExternal", url),
    onLink: (cb) => listen<LinkAction>("link", cb),
    ready: () => ipcRenderer.send("renderer:ready"),
}

contextBridge.exposeInMainWorld("fullcut", api)
