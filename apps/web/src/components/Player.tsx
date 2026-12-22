import type { ReactNode } from "react"
import { Timeline, type Lane } from "@/components/Timeline"

export interface PlayerProps {
    /** Small line at the top: "There's a longer version", "Example", "Searching". */
    status: string
    tone?: "good" | "live" | "quiet" | "bad"
    /** Where the video is, shown top right. */
    source?: string
    /** The big timecode, e.g. "45:09". */
    time: string
    sub?: ReactNode
    lanes?: Lane[]
    title?: string
    actions?: ReactNode
    scanning?: boolean
    /** Timeline length in seconds, when it should be longer than every lane. */
    scale?: number
}

/** The dark panel at the top of the page: the answer drawn as a timeline. Dark in both themes, like a video player. */
export function Player({ status, tone = "quiet", source, time, sub, lanes, title, actions, scanning, scale }: PlayerProps) {
    return (
        <figure className="player" data-tone={tone} data-scanning={scanning || undefined} aria-live="polite">
            <figcaption className="player__top">
                <span className="player__status">
                    <span className="player__dot" aria-hidden="true" />
                    {status}
                </span>
                {source && <span className="player__source">{source}</span>}
            </figcaption>
            <p className="player__time">{time}</p>
            {sub && <p className="player__sub">{sub}</p>}
            {lanes && lanes.length > 0 && <Timeline lanes={lanes} scale={scale} />}
            {(title || actions) && (
                <div className="player__foot">
                    {title && <p className="player__title">{title}</p>}
                    {actions && <div className="player__actions">{actions}</div>}
                </div>
            )}
        </figure>
    )
}
