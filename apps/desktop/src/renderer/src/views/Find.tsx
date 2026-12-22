import { useEffect, useMemo, useRef, type CSSProperties, type FormEvent } from "react"
import { isUrl } from "@core"
import type { Candidate, DownloadItem, DownloadRequest, FindResult, Video } from "../../../shared/api"
import type { FinderState } from "../App"
import { count, formatDuration, howMuchLonger, revealLabel, siteName } from "../format"
import { AlertIcon, CheckIcon, DownloadIcon, ExternalIcon, InfoIcon, LinkIcon, SearchIcon, Spinner } from "../icons"

const api = window.fullcut

interface Props {
    state: FinderState
    ready: boolean
    downloads: DownloadItem[]
    onFind(q: string): void
    onQueryChange(q: string): void
    onCheckRealLength(): void
    onDownload(req: DownloadRequest): void
    onShowDownloads(): void
}

const toRequest = (v: Video): DownloadRequest => ({ url: v.url, title: v.title, thumbnail: v.thumbnail, duration: v.duration, site: v.site, videoId: v.id })

export function FindView({ state, ready, downloads, onFind, onQueryChange, onCheckRealLength, onDownload, onShowDownloads }: Props) {
    const inputRef = useRef<HTMLInputElement>(null)
    const busy = state.phase === "reading" || state.phase === "searching"

    useEffect(() => {
        if (ready && state.phase === "idle") inputRef.current?.focus()
    }, [ready, state.phase])

    // The newest download for each link, so rows can show "42%" or "Saved".
    const byUrl = useMemo(() => {
        const m = new Map<string, DownloadItem>()
        for (const d of downloads) if (!m.has(d.url)) m.set(d.url, d)
        return m
    }, [downloads])

    const submit = (e: FormEvent) => {
        e.preventDefault()
        onFind(state.query)
    }

    const dl = (v: Video, primary = false) => (
        <DownloadButton item={byUrl.get(v.url)} primary={primary} onDownload={() => onDownload(toRequest(v))} onShowDownloads={onShowDownloads} />
    )

    return (
        <div className="view">
            <header className="toolbar">
                <form className="search" onSubmit={submit} role="search">
                    <span className="search-icon">{isUrl(state.query) ? <LinkIcon size={16} /> : <SearchIcon size={16} />}</span>
                    <input
                        ref={inputRef}
                        className="search-input"
                        value={state.query}
                        onChange={(e) => onQueryChange(e.target.value)}
                        onPaste={(e) => {
                            const text = e.clipboardData.getData("text").trim()
                            if (isUrl(text) && !state.query.trim()) {
                                e.preventDefault()
                                onQueryChange(text)
                                onFind(text)
                            }
                        }}
                        placeholder="Paste a video link, or type a title"
                        spellCheck={false}
                        autoComplete="off"
                        aria-label="Video link or title"
                        disabled={!ready}
                    />
                    <button className="btn btn-primary search-go" disabled={!ready || !state.query.trim()} type="submit">
                        {busy ? <Spinner /> : "Find"}
                    </button>
                </form>
            </header>

            <div className="scroll">
                <div className="page">
                    {state.phase === "idle" && <Empty onTry={(q) => { onQueryChange(q); onFind(q) }} />}

                    {state.phase === "reading" && <VideoSkeleton />}

                    {state.video && (
                        <VideoCard video={state.video} real={state.real} onCheck={onCheckRealLength} download={dl(state.video)} />
                    )}

                    {state.phase === "searching" && <Searching hasVideo={!!state.video} />}

                    {state.phase === "error" && (
                        <div className="notice notice-error enter">
                            <AlertIcon size={16} />
                            <div>
                                <strong>Couldn't read that.</strong> {state.error}
                            </div>
                        </div>
                    )}

                    {state.phase === "done" && state.result && <Results result={state.result} video={state.video} dl={dl} />}
                </div>
            </div>
        </div>
    )
}

/* ------------------------------------------------------------------ pieces */

function Empty({ onTry }: { onTry(q: string): void }) {
    return (
        <div className="empty enter">
            <div className="empty-art" aria-hidden="true">
                <div className="art-row art-part">
                    <Bar value={897} max={2709} />
                    <span>14:57</span>
                </div>
                <div className="art-row art-full">
                    <Bar value={2709} max={2709} />
                    <span>45:09</span>
                </div>
            </div>
            <h1>How long is it, really?</h1>
            <p>
                Paste a link to a video that says “FULL”. FullCut shows its real length and finds the longest upload of the same thing.
            </p>
            <button className="btn-link" onClick={() => onTry("https://www.dailymotion.com/video/xc6ro92")}>
                Try an example
            </button>
        </div>
    )
}

function VideoSkeleton() {
    return (
        <div className="card video enter" aria-busy="true">
            <div className="thumb skeleton" />
            <div className="video-body">
                <div className="skeleton line" style={{ width: "70%" }} />
                <div className="skeleton line" style={{ width: "40%" }} />
                <div className="skeleton line big" style={{ width: 120 }} />
            </div>
        </div>
    )
}

function VideoCard({ video, real, onCheck, download }: { video: Video; real: FinderState["real"]; onCheck(): void; download: React.ReactNode }) {
    const shown = real.status === "done" && real.value ? real.value.seconds : video.duration
    const differs = real.status === "done" && real.value && video.duration != null && Math.abs(real.value.seconds - video.duration) > 5

    return (
        <section className="card video enter" aria-label="The video you pasted">
            <div className="thumb">{video.thumbnail ? <img src={video.thumbnail} alt="" draggable={false} /> : null}</div>
            <div className="video-body">
                <h2 className="video-title" title={video.title}>
                    {video.title}
                </h2>
                <div className="video-meta">
                    {[video.uploader, siteName(video.site)].filter(Boolean).join(" · ")}
                </div>
                <div className="video-length-row">
                    <div>
                        <div className="label">{real.status === "done" ? "Real length" : "Length"}</div>
                        <div className="length-hero tnum">{formatDuration(shown)}</div>
                    </div>
                </div>
                <div className="video-actions">
                    {real.status === "idle" && (
                        <button className="btn btn-quiet" onClick={onCheck}>
                            Check real length
                        </button>
                    )}
                    {real.status === "checking" && (
                        <span className="real-note">
                            <Spinner /> Adding up the video's pieces…
                        </span>
                    )}
                    {real.status === "done" && real.value && (
                        <span className="real-note real-ok">
                            <CheckIcon size={14} />
                            {real.value.method === "stream"
                                ? `Counted from the video itself${real.value.pieces ? ` (${count(real.value.pieces, "piece")})` : ""}`
                                : "As the site says. It doesn't share the pieces."}
                            {differs ? `. The page says ${formatDuration(video.duration)}.` : ""}
                        </span>
                    )}
                    {real.status === "error" && (
                        <span className="real-note real-bad" title={real.error}>
                            <AlertIcon size={14} /> Couldn't check it.{" "}
                            <button className="btn-link" onClick={onCheck}>
                                Try again
                            </button>
                        </span>
                    )}
                    <span className="spacer" />
                    <button className="btn btn-icon" onClick={() => api.openExternal(video.url)} title="Open in browser" aria-label="Open in browser">
                        <ExternalIcon size={15} />
                    </button>
                    {download}
                </div>
            </div>
        </section>
    )
}

function Searching({ hasVideo }: { hasVideo: boolean }) {
    return (
        <div className="searching enter">
            <div className="searching-line">
                <Spinner /> {hasVideo ? "Looking for longer uploads on Dailymotion and YouTube…" : "Searching Dailymotion and YouTube…"}
            </div>
            <ul className="versions" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                    <li key={i} className="row row-skeleton" style={{ "--i": i } as CSSProperties}>
                        <div className="skeleton line big" style={{ width: 64 }} />
                        <div className="row-main">
                            <div className="skeleton line" style={{ width: `${70 - i * 12}%` }} />
                            <div className="skeleton line" style={{ width: "30%" }} />
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    )
}

function Results({ result, video, dl }: { result: FindResult; video: Video | null; dl(v: Video, primary?: boolean): React.ReactNode }) {
    const { verdict, longest, longestSimilar, candidates } = result
    const max = Math.max(...candidates.map((c) => c.duration ?? 0), video?.duration ?? 0, 1)
    const failed = result.sources.filter((s) => !s.ok)
    const searched = result.sources.filter((s) => s.ok).map((s) => siteName(s.site))
    const where = searched.length ? searched.join(" and ") : "the sites we know"

    return (
        <>
            {verdict === "longer-found" && longest && video?.duration ? (
                <section className="card headline headline-good enter">
                    <div className="headline-main">
                        <div className="headline-kicker">There's a longer version</div>
                        <div className="headline-length tnum">{formatDuration(longest.duration)}</div>
                        <div className="headline-detail">
                            {howMuchLonger(longest.duration!, video.duration)} than the one you have · same title · {siteName(longest.site)}
                        </div>
                        <div className="compare" aria-hidden="true">
                            <Timeline label="Yours" value={video.duration} max={longest.duration!} />
                            <Timeline label="Longest" value={longest.duration} max={longest.duration!} tone="good" />
                        </div>
                    </div>
                    <div className="headline-actions">
                        {dl(longest, true)}
                        <button className="btn" onClick={() => api.openExternal(longest.url)}>
                            <ExternalIcon size={14} /> Open in browser
                        </button>
                    </div>
                </section>
            ) : verdict === "looks-complete" ? (
                <section className="card headline enter">
                    <div className="headline-main">
                        <div className="headline-title">
                            <CheckIcon size={20} /> This looks like the whole thing
                        </div>
                        <div className="headline-detail">Nothing longer with the same title turned up on {where}.</div>
                    </div>
                </section>
            ) : verdict === "listed" ? (
                <section className="card headline enter">
                    <div className="headline-main">
                        <div className="headline-kicker">{count(candidates.length, "version")} found</div>
                        <div className="headline-length tnum">{formatDuration(longest?.duration ?? candidates[0]?.duration)}</div>
                        <div className="headline-detail">is the longest{longest ? `, on ${siteName(longest.site)}` : ""}.</div>
                    </div>
                </section>
            ) : verdict === "no-matches" ? (
                <section className="card headline enter">
                    <div className="headline-main">
                        <div className="headline-title">No other uploads turned up</div>
                        <div className="headline-detail">Try a shorter title, or paste the video's link instead.</div>
                    </div>
                </section>
            ) : null}

            {longestSimilar && (
                <div className="notice notice-similar enter">
                    <InfoIcon size={16} />
                    <div>
                        There's also a longer upload under a similar title: <strong className="tnum">{formatDuration(longestSimilar.duration)}</strong>. It may be a
                        different show.
                    </div>
                    <button className="btn btn-small" onClick={() => api.openExternal(longestSimilar.url)}>
                        Have a look
                    </button>
                </div>
            )}

            {candidates.length > 0 && (
                <section className="versions-section enter">
                    <div className="section-head">
                        <h3>Every version, longest first</h3>
                        <span className="muted">{count(candidates.length, "length")}</span>
                    </div>
                    <ul className="versions">
                        {candidates.map((c, i) => (
                            <VersionRow key={`${c.site}:${c.id}`} c={c} i={i} max={max} isLongest={c === longest} dl={dl} />
                        ))}
                    </ul>
                </section>
            )}

            {failed.length > 0 && (
                <p className="footnote">
                    Couldn't search {failed.map((s) => siteName(s.site)).join(" or ")} this time{failed[0].error ? ` (${failed[0].error})` : ""}.
                </p>
            )}
        </>
    )
}

function VersionRow({ c, i, max, isLongest, dl }: { c: Candidate; i: number; max: number; isLongest: boolean; dl(v: Video, primary?: boolean): React.ReactNode }) {
    const similar = c.match === "similar-title"
    return (
        <li className="row" data-similar={similar || undefined} style={{ "--i": Math.min(i, 12) } as CSSProperties}>
            <div className={`row-length tnum${isLongest ? " is-longest" : ""}`}>{formatDuration(c.duration)}</div>
            <div className="row-main">
                <div className="row-title" title={c.title}>
                    {c.title}
                </div>
                <div className="row-meta">
                    {c.isOriginal && <span className="tag tag-yours">Yours</span>}
                    <span className={similar ? "match-similar" : undefined}>{similar ? "Similar title, may be a different show" : "Same title"}</span>
                    <span className="dot">·</span>
                    <span>{siteName(c.site)}</span>
                    {c.copies > 1 && (
                        <>
                            <span className="dot">·</span>
                            <span title="Uploads with this same length">{c.copies} copies</span>
                        </>
                    )}
                </div>
                <Bar value={c.duration} max={max} tone={isLongest ? "good" : similar ? "muted" : "plain"} />
            </div>
            <div className="row-actions">
                <button className="btn btn-icon" onClick={() => api.openExternal(c.url)} title="Open in browser" aria-label="Open in browser">
                    <ExternalIcon size={15} />
                </button>
                {dl(c)}
            </div>
        </li>
    )
}

/** A length as a timeline with stops at both ends, like the FullCut mark. */
function Bar({ value, max, tone = "plain" }: { value: number | null; max: number; tone?: "plain" | "good" | "muted" }) {
    const pct = value ? Math.max(2, Math.min(100, (value / max) * 100)) : 0
    return (
        <div className={`timeline timeline-${tone}`} aria-hidden="true">
            <div className="timeline-fill" style={{ width: `${pct}%` }} />
        </div>
    )
}

function Timeline({ label, value, max, tone }: { label: string; value: number | null; max: number; tone?: "good" }) {
    return (
        <div className="compare-row">
            <span className="compare-label">{label}</span>
            <Bar value={value} max={max} tone={tone ?? "plain"} />
            <span className="compare-value tnum">{formatDuration(value)}</span>
        </div>
    )
}

function DownloadButton({ item, primary, onDownload, onShowDownloads }: { item?: DownloadItem; primary?: boolean; onDownload(): void; onShowDownloads(): void }) {
    if (item && (item.status === "downloading" || item.status === "finishing" || item.status === "queued")) {
        const pct = item.percent ?? 0
        return (
            <button className="btn btn-progress" onClick={onShowDownloads} title="See downloads" style={{ "--p": pct / 100 } as CSSProperties}>
                <span className="btn-progress-fill" />
                <span className="btn-progress-text tnum">
                    {item.status === "queued" ? "Waiting…" : item.status === "finishing" ? "Finishing…" : item.percent == null ? "Starting…" : `${Math.floor(pct)}%`}
                </span>
            </button>
        )
    }
    if (item?.status === "done") {
        return (
            <button className="btn btn-saved" onClick={() => api.downloads.showInFolder(item.id).catch(() => {})} title={revealLabel(api.platform)}>
                <CheckIcon size={14} /> Saved
            </button>
        )
    }
    return (
        <button className={primary ? "btn btn-primary" : "btn"} onClick={onDownload}>
            <DownloadIcon size={14} /> Download
        </button>
    )
}
