import type { Candidate, FindResult } from "@fullcut/core"
import type { CSSProperties } from "react"
import { CopyButton } from "@/components/CopyButton"
import { DownloadIcon } from "@/components/Icons"
import type { PlayerProps } from "@/components/Player"
import { Bar } from "@/components/Timeline"
import type { Lane } from "@/components/Timeline"
import { appDownloadLink } from "@/lib/site"
import { copiesText, formatDuration, howMuchLonger, plural, siteName } from "@/lib/words"

function Actions({ c }: { c: { url: string; site: string } }) {
    return (
        <>
            <a className="btn btn--primary" href={c.url} target="_blank" rel="noreferrer">
                Open on {siteName(c.site)}
            </a>
            <a className="btn btn--on-dark" href={appDownloadLink(c.url)}>
                <DownloadIcon />
                Download in the app
            </a>
        </>
    )
}

/** The answer, as the dark player panel at the top. */
export function resultPlayer(result: FindResult): PlayerProps {
    const { verdict, original, longest, longestSimilar, candidates } = result
    const yours = original?.duration ?? null
    const yoursLane: Lane[] = original ? [{ label: "Yours", seconds: yours, kind: "yours" }] : []

    if (verdict === "longer-found" && longest?.duration && yours) {
        return {
            status: "There's a longer version",
            tone: "good",
            source: siteName(longest.site),
            time: formatDuration(longest.duration),
            sub: (
                <>
                    <strong>{howMuchLonger(longest.duration, yours)}</strong> than the {formatDuration(yours)} you have
                </>
            ),
            lanes: [...yoursLane, { label: "Whole", seconds: longest.duration, kind: "full" }],
            title: longest.title,
            actions: <Actions c={longest} />,
        }
    }
    if (verdict === "looks-complete" && original) {
        return {
            status: "This looks like the whole thing",
            tone: "good",
            source: siteName(original.site),
            time: formatDuration(yours),
            sub: "Nothing meaningfully longer turned up under the same title",
            lanes: [{ label: "Yours", seconds: yours, kind: "full" }],
            title: original.title,
            actions: <Actions c={original} />,
        }
    }
    if (verdict === "no-matches") {
        return {
            status: "Nothing matched",
            tone: "bad",
            time: "--:--",
            sub: "Try the title in other words, or paste a link to the video instead",
        }
    }
    // "listed": a title search, or a link whose site doesn't say how long it is.
    const top = longest ?? longestSimilar ?? candidates[0]
    const onlySimilar = candidates.filter((c) => !c.isOriginal).every((c) => c.match === "similar-title")
    return {
        status: original || onlySimilar ? "The longest upload found" : "Longest upload with this title",
        tone: "good",
        source: top ? siteName(top.site) : undefined,
        time: formatDuration(top?.duration ?? null),
        sub: original
            ? `${siteName(original.site)} doesn't say how long yours is, so compare it with what you're watching`
            : onlySimilar
              ? "Similar titles only, so check it's the right show"
              : "Every other length is listed below",
        lanes: top?.duration ? [{ label: "Longest", seconds: top.duration, kind: "full" }] : undefined,
        title: top?.title,
        actions: top ? <Actions c={top} /> : undefined,
    }
}

function Row({ c, max, isLongest, index }: { c: Candidate; max: number; isLongest: boolean; index: number }) {
    const kind = c.isOriginal ? "yours" : isLongest ? "longest" : c.match === "same-title" ? "same" : "similar"
    const tag = c.isOriginal ? "Yours" : isLongest ? "Longest" : c.match === "same-title" ? "Same title" : "Similar title"
    return (
        <li className="row" data-kind={kind} style={{ "--i": index } as CSSProperties}>
            <a className="row__main" href={c.url} target="_blank" rel="noreferrer">
                <span className="row__len">{c.duration == null ? "?" : formatDuration(c.duration)}</span>
                <span className="row__info">
                    <span className="row__title">{c.title}</span>
                    <span className="row__meta">
                        <span className="row__tag">{tag}</span>
                        {c.match === "similar-title" && !c.isOriginal && <span className="row__warn">may be a different show</span>}
                        <span className="row__site">{siteName(c.site)}</span>
                        <span>{copiesText(c)}</span>
                    </span>
                </span>
                <Bar share={c.duration && max ? c.duration / max : 0} kind={kind} />
            </a>
            <a
                className="icon-btn"
                href={appDownloadLink(c.url)}
                aria-label={`Download the ${formatDuration(c.duration)} upload in the app`}
                title="Download in the app"
            >
                <DownloadIcon />
            </a>
        </li>
    )
}

/** Everything under the player: the similar-title note, every length, numbered parts. */
export function Versions({ result }: { result: FindResult }) {
    const { candidates, longest, longestSimilar, parts, sources, query, verdict } = result
    const max = Math.max(0, ...candidates.map((c) => c.duration ?? 0))
    const uploads = candidates.reduce((n, c) => n + c.copies, 0)
    const failed = sources.filter((s) => !s.ok)
    const similar = longestSimilar && longestSimilar.id !== longest?.id && verdict !== "listed" ? longestSimilar : null

    return (
        <section className="versions wrap" aria-label="Every version">
            {similar && (
                <aside className="similar">
                    <span className="similar__len">{formatDuration(similar.duration)}</span>
                    <p>
                        <strong>Also worth a look:</strong> a longer upload under a similar title, &ldquo;{similar.title}&rdquo;. It
                        may be the same drama renamed, or a different show.
                    </p>
                    <a className="btn btn--ghost" href={similar.url} target="_blank" rel="noreferrer">
                        Open it
                    </a>
                </aside>
            )}

            {candidates.length > 0 && (
                <>
                    <header className="versions__head">
                        <h2>Every version, longest first</h2>
                        <p>
                            {plural(candidates.length, "length")} from {plural(uploads, "upload")}
                        </p>
                    </header>
                    <ol className="rows">
                        {candidates.map((c, i) => (
                            <Row key={`${c.site}:${c.id}`} c={c} max={max} isLongest={c.id === longest?.id} index={i} />
                        ))}
                    </ol>
                </>
            )}

            {parts.length > 0 && (
                <div className="parts">
                    <h2>Also uploaded in {parts.length} numbered parts</h2>
                    <ol>
                        {parts.map((p) => (
                            <li key={p.id}>
                                <a href={p.url} target="_blank" rel="noreferrer">
                                    <span>Part {p.part}</span>
                                    <span className="mono">{formatDuration(p.duration)}</span>
                                </a>
                            </li>
                        ))}
                    </ol>
                </div>
            )}

            <footer className="versions__foot">
                <p>
                    Uploads within a few seconds of each other are copies of one file, so they share a row. Searched{" "}
                    {sources.map((s) => siteName(s.site)).join(", ")} for <q>{query}</q>
                    {failed.length > 0 && <>; {failed.map((s) => siteName(s.site)).join(", ")} didn&rsquo;t answer, so some may be missing</>}
                </p>
                <CopyButton label="Copy link to this result" />
            </footer>
        </section>
    )
}
