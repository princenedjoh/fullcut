"use client"

import type { FindResult, Video } from "@fullcut/core"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react"
import { Result } from "@/components/Result"
import { EXAMPLES } from "@/lib/site"
import { formatDuration, siteName } from "@/lib/words"

type Phase =
    | { kind: "idle" }
    | { kind: "working"; original: Video | null; done: number; total: number }
    | { kind: "done"; result: FindResult }
    | { kind: "error"; message: string }

type Working = Extract<Phase, { kind: "working" }>

const WORKING: Working = { kind: "working", original: null, done: 0, total: 0 }

const isLink = (s: string) => /^https?:\/\//i.test(s.trim())

export function Finder() {
    const router = useRouter()
    const q = (useSearchParams().get("q") ?? "").trim()
    const [attempt, setAttempt] = useState(0)
    const [run, setRun] = useState<{ key: string; phase: Phase }>({ key: "", phase: { kind: "idle" } })
    const inputRef = useRef<HTMLInputElement>(null)

    const key = `${attempt}:${q}`
    const phase: Phase = !q ? { kind: "idle" } : run.key === key ? run.phase : WORKING

    useEffect(() => {
        if (!q) return
        const ctrl = new AbortController()
        let current: Phase = WORKING
        const set = (p: Phase) => {
            current = p
            setRun({ key, phase: p })
        }

        ;(async () => {
            const res = await fetch(`/api/find/stream?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
            if (!res.body) throw new Error("No answer")
            const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
            let buffer = ""
            for (;;) {
                const { value, done } = await reader.read()
                if (done) break
                buffer += value
                let nl: number
                while ((nl = buffer.indexOf("\n")) >= 0) {
                    const line = buffer.slice(0, nl).trim()
                    buffer = buffer.slice(nl + 1)
                    if (!line) continue
                    const msg = JSON.parse(line)
                    const working: Working = current.kind === "working" ? current : WORKING
                    if (msg.type === "original") set({ ...working, original: msg.video })
                    else if (msg.type === "searching") set({ ...working, done: msg.done, total: msg.total })
                    else if (msg.type === "result") set({ kind: "done", result: msg.result })
                    else if (msg.type === "error") set({ kind: "error", message: msg.message })
                }
            }
            if (current.kind === "working") set({ kind: "error", message: "The search stopped before it finished. Try again." })
        })().catch(() => {
            if (!ctrl.signal.aborted) set({ kind: "error", message: "Couldn't reach FullCut. Check your connection and try again." })
        })

        return () => ctrl.abort()
    }, [q, key])

    function submit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault()
        const value = String(new FormData(e.currentTarget).get("q") ?? "").trim()
        if (!value) {
            inputRef.current?.focus()
            return
        }
        if (value === q) setAttempt((a) => a + 1)
        else router.push(`/?q=${encodeURIComponent(value)}`, { scroll: false })
        inputRef.current?.blur()
    }

    return (
        <>
            <form className="search" onSubmit={submit} role="search">
                <label htmlFor="q" className="sr-only">
                    Paste a video link or type a title
                </label>
                <input
                    key={q}
                    ref={inputRef}
                    id="q"
                    name="q"
                    type="text"
                    inputMode="url"
                    defaultValue={q}
                    placeholder="Paste a video link or type a title"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    maxLength={500}
                    enterKeyHint="search"
                />
                <button type="submit" className="btn btn--primary search__go" disabled={phase.kind === "working"}>
                    {phase.kind === "working" ? "Finding…" : "Find it"}
                </button>
            </form>

            {phase.kind === "idle" && (
                <p className="examples">
                    Try one:{" "}
                    {EXAMPLES.map((ex, i) => (
                        <span key={ex.q}>
                            {i > 0 && " or "}
                            <Link href={`/?q=${encodeURIComponent(ex.q)}`} scroll={false}>
                                {ex.label}
                            </Link>
                        </span>
                    ))}
                </p>
            )}

            {phase.kind === "idle" && (
                <figure className="demo" aria-label="Example: a 14:57 upload called FULL, and the 45:09 version FullCut found">
                    <div className="demo__row" data-kind="yours">
                        <span className="demo__name">The &ldquo;FULL&rdquo; upload you found</span>
                        <span className="num demo__len">14:57</span>
                        <span className="track"><span className="track__fill" style={{ "--w": 0.331 } as CSSProperties} /></span>
                    </div>
                    <div className="demo__row" data-kind="longest">
                        <span className="demo__name">The whole thing</span>
                        <span className="num demo__len">45:09</span>
                        <span className="track"><span className="track__fill" style={{ "--w": 1 } as CSSProperties} /></span>
                    </div>
                </figure>
            )}

            <div className="outcome">
                {phase.kind === "working" && <Progress key={key} phase={phase} isLink={isLink(q)} q={q} />}
                {phase.kind === "error" && (
                    <div className="problem" role="alert">
                        <p>{phase.message}</p>
                        <button type="button" className="btn btn--ghost" onClick={() => setAttempt((a) => a + 1)}>
                            Try again
                        </button>
                    </div>
                )}
                {phase.kind === "done" && <Result result={phase.result} />}
            </div>
        </>
    )
}

function Progress({ phase, isLink, q }: { phase: Working; isLink: boolean; q: string }) {
    const seconds = useSeconds()
    const { original, done, total } = phase
    const searching = total > 0
    const readDone = !isLink || original != null

    // A rough sense of how far along it is: reading the link, then searches coming back.
    const progress = !readDone ? 0.12 : !searching ? 0.3 : 0.3 + 0.62 * (done / total)
    const allBack = searching && done === total

    return (
        <div className="working" aria-live="polite">
            <div className="working__bar">
                <span style={{ transform: `scaleX(${progress})` }} />
            </div>
            <ol className="steps">
                {isLink && (
                    <li data-state={original ? "done" : "active"}>
                        <p>{original ? "Read the link" : "Reading the link"}</p>
                        {original && (
                            <p className="steps__detail">
                                <span className="num steps__len">{formatDuration(original.duration)}</span>
                                <span className="steps__title">{original.title}</span>
                            </p>
                        )}
                    </li>
                )}
                <li data-state={!readDone ? "waiting" : allBack ? "done" : "active"}>
                    <p>
                        Looking for other uploads{!isLink && <> of <q>{q}</q></>}
                    </p>
                    {searching && (
                        <p className="steps__detail">
                            {done} of {total} {total === 1 ? "search" : "searches"} back
                        </p>
                    )}
                </li>
                <li data-state={allBack ? "active" : "waiting"}>
                    <p>Grouping copies by length</p>
                </li>
            </ol>
            <p className="working__time">
                <span className="num">{seconds}s</span> · this usually takes 5 to 20 seconds
                {original && original.duration == null && <> · {siteName(original.site)} doesn&rsquo;t share lengths</>}
            </p>
        </div>
    )
}

function useSeconds() {
    const [seconds, setSeconds] = useState(0)
    useEffect(() => {
        const start = Date.now()
        const t = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 250)
        return () => clearInterval(t)
    }, [])
    return seconds
}
