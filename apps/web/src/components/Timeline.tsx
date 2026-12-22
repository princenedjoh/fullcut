import type { CSSProperties } from "react"
import { formatDuration } from "@/lib/words"

export type LaneKind = "yours" | "full" | "similar" | "pending"

export interface Lane {
    label: string
    seconds: number | null
    kind: LaneKind
}

/** A tick every 5, 10, 15 or 30 minutes, so there are about four to eight of them. */
function tickStep(max: number) {
    const minutes = max / 60
    if (minutes <= 25) return 5 * 60
    if (minutes <= 70) return 10 * 60
    if (minutes <= 130) return 15 * 60
    return 30 * 60
}

/**
 * A video-editor timeline: minute ticks along the top, one lane per upload, each drawn
 * from 0:00 to its length with stops at both ends (the FullCut mark). When "yours" is
 * shorter than the full one, a line shows where your upload stops.
 */
export function Timeline({ lanes, scale }: { lanes: Lane[]; scale?: number }) {
    const known = lanes.map((l) => l.seconds ?? 0)
    const max = Math.max(scale ?? 0, ...known, 60)
    const step = tickStep(max)
    const ticks: number[] = []
    for (let t = 0; t <= max + 1; t += step) ticks.push(t)

    const yours = lanes.find((l) => l.kind === "yours")?.seconds ?? null
    const longest = Math.max(...lanes.filter((l) => l.kind !== "yours").map((l) => l.seconds ?? 0), 0)
    const showStop = yours != null && longest > yours * 1.05

    return (
        <div className="tl" style={{ "--max": max } as CSSProperties}>
            <div className="tl__axis" aria-hidden="true">
                {ticks.map((t) => (
                    <span key={t} className="tl__tick" style={{ "--at": t / max } as CSSProperties}>
                        <span className="tl__tick-label">{formatDuration(t)}</span>
                    </span>
                ))}
            </div>
            <div className="tl__lanes">
                {lanes.map((l, i) => (
                    <div key={i} className="tl__lane" data-kind={l.kind}>
                        <span className="tl__label">{l.label}</span>
                        <span className="tl__track">
                            <span
                                className="tl__clip"
                                style={{ "--w": l.seconds ? l.seconds / max : 0, "--i": i } as CSSProperties}
                                aria-label={l.seconds ? `${l.label}: ${formatDuration(l.seconds)}` : l.label}
                            >
                                {l.kind !== "pending" && <span className="tl__len">{formatDuration(l.seconds)}</span>}
                            </span>
                        </span>
                    </div>
                ))}
                {showStop && (
                    <span className="tl__stop" style={{ "--at": yours! / max } as CSSProperties} aria-hidden="true">
                        <span>stops here</span>
                    </span>
                )}
            </div>
        </div>
    )
}

/** One length as a small bar with end stops, scaled against the longest. For the list. */
export function Bar({ share, kind }: { share: number; kind: "yours" | "longest" | "same" | "similar" }) {
    return (
        <span className="bar" data-kind={kind} aria-hidden="true">
            <span className="bar__fill" style={{ "--w": Math.max(share, 0.02) } as CSSProperties} />
        </span>
    )
}
