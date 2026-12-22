"use client"

import type { FindResult, Video } from "@fullcut/core"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { Player, type PlayerProps } from "@/components/Player"
import { resultPlayer, Versions } from "@/components/Result"
import { examplePlayer } from "@/components/Example"
import { SearchForm } from "@/components/SearchForm"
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

export function Finder({ intro }: { intro: ReactNode }) {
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
            if (current.kind === "working") set({ kind: "error", message: "The search stopped before it finished. Try again" })
        })().catch(() => {
            if (!ctrl.signal.aborted) set({ kind: "error", message: "Couldn't reach FullCut. Check your connection and try again" })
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

    const player: PlayerProps | null =
        phase.kind === "idle"
            ? examplePlayer()
            : phase.kind === "done"
              ? resultPlayer(phase.result)
              : phase.kind === "error"
                ? {
                      status: "Something went wrong",
                      tone: "bad",
                      time: "--:--",
                      sub: phase.message,
                      actions: (
                          <button type="button" className="btn btn--on-dark" onClick={() => setAttempt((a) => a + 1)}>
                              Try again
                          </button>
                      ),
                  }
                : null

    return (
        <>
            <section className="hero wrap">
                <div className="hero__text">
                    {intro}
                    <SearchForm q={q} busy={phase.kind === "working"} inputRef={inputRef} onSubmit={submit} />
                    <p className="examples">
                        Try{" "}
                        {EXAMPLES.map((ex, i) => (
                            <span key={ex.q}>
                                {i > 0 && " or "}
                                <Link href={`/?q=${encodeURIComponent(ex.q)}`} scroll={false}>
                                    {ex.label}
                                </Link>
                            </span>
                        ))}
                    </p>
                </div>
                <div className="hero__stage">
                    {player ? <Player key={key + phase.kind} {...player} /> : phase.kind === "working" && <WorkingPlayer key={key} phase={phase} q={q} />}
                </div>
            </section>
            {phase.kind === "done" && <Versions result={phase.result} />}
        </>
    )
}

function WorkingPlayer({ phase, q }: { phase: Working; q: string }) {
    const seconds = useSeconds()
    const { original, done, total } = phase
    const reading = isLink(q) && !original
    const sub = reading
        ? "Reading the link"
        : total
          ? `${done} of ${total} searches back · ${seconds}s`
          : `Looking for other uploads · ${seconds}s`
    return (
        <Player
            status="Searching"
            tone="live"
            scanning
            source={original ? siteName(original.site) : undefined}
            time={original?.duration ? formatDuration(original.duration) : "--:--"}
            sub={
                <>
                    {sub}
                    {original && original.duration == null && <> · {siteName(original.site)} doesn&rsquo;t share lengths</>}
                </>
            }
            lanes={[
                ...(original?.duration ? [{ label: "Yours", seconds: original.duration, kind: "yours" as const }] : []),
                { label: "Whole", seconds: null, kind: "pending" as const },
            ]}
            title={original?.title ?? (isLink(q) ? undefined : q)}
            scale={original?.duration ? original.duration * 2.5 : undefined}
        />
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
