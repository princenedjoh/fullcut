import type { Candidate, FindResult, Video } from "@fullcut/core"
import type { CSSProperties, ReactNode } from "react"
import { CopyButton } from "@/components/CopyButton"
import { appDownloadLink } from "@/lib/site"
import { copiesText, formatDuration, howMuchLonger, plural, siteName } from "@/lib/words"

function Headline({ result }: { result: FindResult }) {
    const { verdict, original, longest, longestSimilar, candidates } = result
    const yours = original?.duration ?? null

    if (verdict === "longer-found" && longest?.duration && yours) {
        return (
            <Hero
                tone="good"
                label="There's a longer version"
                length={longest.duration}
                sub={
                    <>
                        <strong>{howMuchLonger(longest.duration, yours)}</strong> than the{" "}
                        <span className="num">{formatDuration(yours)}</span> you have.
                    </>
                }
                pick={longest}
            />
        )
    }
    if (verdict === "looks-complete" && original) {
        const pick = candidates.find((c) => c.isOriginal) ?? null
        return (
            <Hero
                label="This looks like the whole thing"
                length={yours}
                sub="Nothing meaningfully longer turned up under the same title."
                pick={pick}
                fallback={original}
            />
        )
    }
    if (verdict === "no-matches") {
        return (
            <div className="verdict">
                <p className="verdict__label">Nothing matched</p>
                <p className="verdict__sub">Try the title in other words, or paste a link to the video instead.</p>
            </div>
        )
    }
    // "listed": a title search, or a link whose site doesn't say how long it is.
    const top = longest ?? longestSimilar ?? candidates[0]
    const others = candidates.filter((c) => !c.isOriginal)
    const onlySimilar = others.length > 0 && others.every((c) => c.match === "similar-title")
    const checkShow = onlySimilar ? "These have similar titles, not the same one, so check it's the right show." : ""
    return (
        <Hero
            label={original || onlySimilar ? "The longest upload we found" : "Longest upload with this title"}
            length={top?.duration ?? null}
            sub={
                original
                    ? `${siteName(original.site)} doesn't tell us how long your video is, so compare this with what you're watching. ${checkShow}`
                    : checkShow || "Every other length is listed below, longest first."
            }
            pick={top ?? null}
        />
    )
}

function Hero({
    label,
    length,
    sub,
    pick,
    fallback,
    tone,
}: {
    label: string
    length: number | null
    sub: ReactNode
    pick: Candidate | null
    fallback?: Video
    tone?: "good"
}) {
    const target = pick ?? fallback
    return (
        <div className="verdict" data-tone={tone}>
            <p className="verdict__label">{label}</p>
            <p className="verdict__length num">{formatDuration(length)}</p>
            <p className="verdict__sub">{sub}</p>
            {target && (
                <>
                    <p className="verdict__title">{target.title}</p>
                    <div className="verdict__actions">
                        <a className="btn btn--primary" href={target.url} target="_blank" rel="noreferrer">
                            Open on {siteName(target.site)}
                        </a>
                        <a className="btn btn--ghost" href={appDownloadLink(target.url)}>
                            Download in the app
                        </a>
                    </div>
                </>
            )}
        </div>
    )
}

function Similar({ c }: { c: Candidate }) {
    return (
        <aside className="similar">
            <p className="similar__head">
                Also worth a look: <span className="num">{formatDuration(c.duration)}</span> under a similar title
            </p>
            <p className="similar__title">{c.title}</p>
            <p className="similar__note">It may be the same drama renamed, or a different show. Open it to check.</p>
            <p className="similar__actions">
                <a href={c.url} target="_blank" rel="noreferrer">
                    Open
                </a>
                <a href={appDownloadLink(c.url)}>Download in the app</a>
            </p>
        </aside>
    )
}

function Row({ c, max, isLongest, index }: { c: Candidate; max: number; isLongest: boolean; index: number }) {
    const share = c.duration && max ? Math.max(c.duration / max, 0.015) : 0
    const kind = c.isOriginal ? "yours" : isLongest ? "longest" : c.match === "same-title" ? "same" : "similar"
    return (
        <li className="row" data-kind={kind} style={{ "--i": index, "--w": share } as CSSProperties}>
            <p className="row__len num">{c.duration == null ? "?" : formatDuration(c.duration)}</p>
            <div className="row__body">
                <div className="track" aria-hidden="true">
                    <span className="track__fill" />
                </div>
                <p className="row__meta">
                    {c.isOriginal && <span className="tag tag--yours">Yours</span>}
                    {isLongest && !c.isOriginal && <span className="tag tag--longest">Longest</span>}
                    <span>{copiesText(c)}</span>
                    <span>{siteName(c.site)}</span>
                    {c.match === "same-title" ? (
                        <span>Same title</span>
                    ) : (
                        <span className="row__warn">Similar title, may be a different show</span>
                    )}
                </p>
                <p className="row__title">{c.title}</p>
            </div>
            <p className="row__actions">
                <a href={c.url} target="_blank" rel="noreferrer" aria-label={`Open the ${formatDuration(c.duration)} upload`}>
                    Open
                </a>
                <a href={appDownloadLink(c.url)}>Download in the app</a>
            </p>
        </li>
    )
}

export function Result({ result }: { result: FindResult }) {
    const { candidates, longest, longestSimilar, parts, sources, query } = result
    const max = Math.max(0, ...candidates.map((c) => c.duration ?? 0))
    const uploads = candidates.reduce((n, c) => n + c.copies, 0)
    const failed = sources.filter((s) => !s.ok)
    const shownSimilar = longestSimilar && longestSimilar.id !== longest?.id ? longestSimilar : null

    return (
        <section className="result" aria-label="Result">
            <Headline result={result} />
            {shownSimilar && result.verdict !== "listed" && <Similar c={shownSimilar} />}

            {candidates.length > 0 && (
                <div className="versions">
                    <div className="versions__head">
                        <h2>All versions, longest first</h2>
                        <p>
                            {plural(candidates.length, "length")} from {plural(uploads, "upload")}
                        </p>
                    </div>
                    <ol className="rows">
                        {candidates.map((c, i) => (
                            <Row key={`${c.site}:${c.id}`} c={c} max={max} isLongest={c.id === longest?.id} index={i} />
                        ))}
                    </ol>
                    <p className="versions__hint">
                        Uploads within a few seconds of each other are copies of one file, so they share a row. “Download in the
                        app” opens FullCut on your computer.
                    </p>
                </div>
            )}

            {parts.length > 0 && (
                <div className="parts">
                    <h2>It&rsquo;s also uploaded in {parts.length} numbered parts</h2>
                    <ol>
                        {parts.map((p) => (
                            <li key={p.id}>
                                <span>Part {p.part}</span>
                                <span className="num">{formatDuration(p.duration)}</span>
                                <a href={p.url} target="_blank" rel="noreferrer">
                                    Open
                                </a>
                            </li>
                        ))}
                    </ol>
                </div>
            )}

            <div className="result__foot">
                <p>
                    Searched {sources.map((s) => siteName(s.site)).join(", ")} for <q>{query}</q>.
                    {failed.length > 0 && (
                        <span className="result__warn">
                            {" "}
                            {failed.map((s) => siteName(s.site)).join(", ")} didn&rsquo;t answer, so this may be missing
                            some.
                        </span>
                    )}
                </p>
                <CopyButton label="Copy link to this result" />
            </div>
        </section>
    )
}
