import type { CSSProperties } from "react"
import type { DownloadItem, Settings } from "../../../shared/api"
import { folderLabel, formatBytes, formatDuration, formatSpeed, formatTimeLeft, revealLabel, siteName } from "../format"
import { AlertIcon, CloseIcon, DownloadIcon, FolderIcon, MusicIcon, RetryIcon, Spinner } from "../icons"

const api = window.fullcut

const QUALITIES: { label: string; value: number | null }[] = [
    { label: "Best available", value: null },
    { label: "Up to 1080p", value: 1080 },
    { label: "Up to 720p", value: 720 },
    { label: "Up to 480p", value: 480 },
]

interface Props {
    items: DownloadItem[]
    settings: Settings | null
    onSettings(s: Settings): void
    onFind(): void
}

export function DownloadsView({ items, settings, onSettings, onFind }: Props) {
    const finished = items.some((i) => i.status === "done" || i.status === "failed" || i.status === "cancelled")
    const set = (patch: Partial<Settings>) => api.settings.set(patch).then(onSettings)

    return (
        <div className="view">
            <header className="toolbar toolbar-title">
                <h1>Downloads</h1>
                <span className="spacer" />
                {finished && (
                    <button className="btn btn-quiet" onClick={() => api.downloads.clearFinished()}>
                        Clear finished
                    </button>
                )}
            </header>

            <div className="scroll">
                <div className="page">
                    {settings && (
                        <section className="card prefs" aria-label="Download options">
                            <div className="pref">
                                <div className="pref-label">Save to</div>
                                <div className="pref-value">
                                    <button className="folder-chip" onClick={() => api.settings.openFolder()} title={settings.outDir}>
                                        <FolderIcon size={14} />
                                        <span>{folderLabel(settings.outDir)}</span>
                                    </button>
                                    <button className="btn btn-small" onClick={() => api.settings.chooseFolder().then(onSettings)}>
                                        Change…
                                    </button>
                                </div>
                            </div>
                            <div className="pref">
                                <div className="pref-label" id="sound-only">
                                    Sound only
                                    <span className="pref-hint">Saves an MP3 instead of the video</span>
                                </div>
                                <div className="pref-value">
                                    <Switch checked={settings.audioOnly} labelledBy="sound-only" onChange={(audioOnly) => set({ audioOnly })} />
                                </div>
                            </div>
                            <div className="pref" data-disabled={settings.audioOnly || undefined}>
                                <label className="pref-label" htmlFor="quality">
                                    Quality
                                    <span className="pref-hint">Lower means smaller files</span>
                                </label>
                                <div className="pref-value">
                                    <select
                                        id="quality"
                                        className="select"
                                        value={settings.maxHeight ?? ""}
                                        disabled={settings.audioOnly}
                                        onChange={(e) => set({ maxHeight: e.target.value ? Number(e.target.value) : null })}
                                    >
                                        {QUALITIES.map((q) => (
                                            <option key={q.label} value={q.value ?? ""}>
                                                {q.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </section>
                    )}

                    {items.length === 0 ? (
                        <div className="empty empty-small enter">
                            <DownloadIcon size={28} />
                            <h2>Nothing here yet</h2>
                            <p>Find a video and press Download. It shows up here while it saves.</p>
                            <button className="btn-link" onClick={onFind}>
                                Find a video
                            </button>
                        </div>
                    ) : (
                        <ul className="downloads">
                            {items.map((item) => (
                                <DownloadRow key={item.id} item={item} />
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    )
}

function DownloadRow({ item }: { item: DownloadItem }) {
    const active = item.status === "downloading" || item.status === "finishing" || item.status === "queued"
    const pct = item.percent ?? 0

    let status: React.ReactNode
    switch (item.status) {
        case "queued":
            status = "Waiting for another download to finish"
            break
        case "downloading":
            status =
                item.percent == null ? (
                    <>
                        <Spinner size={12} /> Starting…
                    </>
                ) : (
                    [
                        `${Math.floor(pct)}%`,
                        item.totalBytes ? `of ${formatBytes(item.totalBytes)}` : "",
                        formatSpeed(item.speed),
                        formatTimeLeft(item.eta),
                    ]
                        .filter(Boolean)
                        .join(" · ")
                        .replace("% · of", "% of")
                )
            break
        case "finishing":
            status = item.audioOnly ? "Turning it into an MP3…" : "Putting sound and picture together…"
            break
        case "done":
            status = ["Saved", formatBytes(item.size)].filter(Boolean).join(" · ")
            break
        case "cancelled":
            status = "Cancelled"
            break
        case "failed":
            status = (
                <span className="dl-error" title={item.error}>
                    <AlertIcon size={13} /> Couldn't download. {item.error}
                </span>
            )
            break
    }

    return (
        <li className="card download enter" data-status={item.status}>
            <div className="dl-thumb">
                {item.thumbnail ? <img src={item.thumbnail} alt="" draggable={false} /> : <DownloadIcon size={18} />}
                {item.duration ? <span className="dl-duration tnum">{formatDuration(item.duration)}</span> : null}
            </div>
            <div className="dl-main">
                <div className="dl-title" title={item.title}>
                    {item.audioOnly && <MusicIcon size={13} className="dl-kind" />}
                    {item.title}
                </div>
                {active && (
                    <div className="bar" aria-hidden="true">
                        <div
                            className={`bar-fill${item.status === "queued" || item.percent == null || item.status === "finishing" ? " bar-indeterminate" : ""}`}
                            style={{ transform: item.percent == null || item.status === "finishing" ? undefined : `scaleX(${pct / 100})` } as CSSProperties}
                        />
                    </div>
                )}
                <div className="dl-status tnum" role="status">
                    {status}
                    {!active && item.site ? <span className="muted"> · {siteName(item.site)}</span> : null}
                </div>
            </div>
            <div className="dl-actions">
                {active && (
                    <button className="btn btn-icon" onClick={() => api.downloads.cancel(item.id)} title="Cancel" aria-label="Cancel download">
                        <CloseIcon size={15} />
                    </button>
                )}
                {item.status === "done" && (
                    <>
                        <button className="btn" onClick={() => api.downloads.showInFolder(item.id).catch(() => {})}>
                            {revealLabel(api.platform)}
                        </button>
                        <button className="btn btn-icon" onClick={() => api.downloads.remove(item.id)} title="Remove from list" aria-label="Remove from list">
                            <CloseIcon size={15} />
                        </button>
                    </>
                )}
                {(item.status === "failed" || item.status === "cancelled") && (
                    <>
                        <button className="btn" onClick={() => api.downloads.retry(item.id)}>
                            <RetryIcon size={14} /> Try again
                        </button>
                        <button className="btn btn-icon" onClick={() => api.downloads.remove(item.id)} title="Remove from list" aria-label="Remove from list">
                            <CloseIcon size={15} />
                        </button>
                    </>
                )}
            </div>
        </li>
    )
}

function Switch({ checked, onChange, labelledBy }: { checked: boolean; onChange(v: boolean): void; labelledBy: string }) {
    return (
        <button className="switch" role="switch" aria-checked={checked} aria-labelledby={labelledBy} onClick={() => onChange(!checked)}>
            <span className="switch-knob" />
        </button>
    )
}
