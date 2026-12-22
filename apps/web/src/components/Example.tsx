import Link from "next/link"
import type { PlayerProps } from "@/components/Player"
import { EXAMPLE } from "@/lib/site"
import { formatDuration } from "@/lib/words"

/** The example shown before you search: a real result, so there's something to look at. */
export const examplePlayer = (): PlayerProps => ({
    status: "Example",
    tone: "quiet",
    source: "Dailymotion",
    time: formatDuration(EXAMPLE.whole),
    sub: (
        <>
            A real {formatDuration(EXAMPLE.yours)} &ldquo;FULL&rdquo; upload. <strong>The whole drama is 3× longer</strong>
        </>
    ),
    lanes: [
        { label: "Yours", seconds: EXAMPLE.yours, kind: "yours" },
        { label: "Whole", seconds: EXAMPLE.whole, kind: "full" },
    ],
    title: EXAMPLE.title,
    actions: (
        <Link className="btn btn--on-dark" href={`/?q=${encodeURIComponent(EXAMPLE.q)}`} scroll={false}>
            Try this one
        </Link>
    ),
})
