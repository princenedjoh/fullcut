import { APP_RELEASES, cliCommand, downloadLink, esc, formatDuration, fragment, howMuchLonger, longerVersion, siteName } from "./shared"
import type { Candidate, FindResult, Job, TabState } from "./shared"

const view = document.getElementById("view")!
const form = document.getElementById("search") as HTMLFormElement
const input = document.getElementById("q") as HTMLInputElement

type Screen = { kind: "tab"; tabId: number | null } | { kind: "search"; query: string }

let screen: Screen = { kind: "tab", tabId: null }
let tabId: number | null = null
/** What's on screen right now, so polling can update in place instead of redrawing. */
let shown = ""
let pollTimer = 0

const send = <T>(msg: unknown) => chrome.runtime.sendMessage(msg) as Promise<T>

/* ------------------------------------------------------------------ small helpers */

const len = (s: number | null | undefined) => formatDuration(s)

const ICON = {
    open: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M6 3.5h6.5V10M12.25 3.75 4 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    download: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 2.5v8M4.75 7.5 8 10.75l3.25-3.25M3 13.25h10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    copy: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M6.75 9.25a2.5 2.5 0 0 0 3.54 0l2.12-2.12a2.5 2.5 0 0 0-3.54-3.54l-.7.7M9.25 6.75a2.5 2.5 0 0 0-3.54 0L3.59 8.87a2.5 2.5 0 0 0 3.54 3.54l.7-.7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
    check: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    back: `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M9.5 3.5 5 8l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
}

function thumbOf(v: { thumbnail?: string; site: string; id: string } | null | undefined) {
    if (!v) return ""
    if (v.thumbnail) return v.thumbnail
    if (v.site === "youtube" && /^[\w-]{11}$/.test(v.id)) return `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`
    return ""
}

/* ------------------------------------------------------------------ pieces */

function nowCard(title: string | undefined, duration: number | null | undefined, site: string, thumb: string, label = "You're watching") {
    return `<section class="now">
        <div class="thumb">${thumb ? `<img src="${esc(thumb)}" alt="" />` : ""}<span class="thumb-len">${esc(len(duration))}</span></div>
        <div class="now-text">
            <p class="eyebrow">${esc(label)} · ${esc(siteName(site))}</p>
            <p class="now-title" title="${esc(title)}">${esc(title || "Reading the video…")}</p>
        </div>
    </section>`
}

function actions(url: string, opts: { primary?: string } = {}) {
    if (opts.primary) {
        return `<div class="hero-actions">
            <a class="btn primary" href="${esc(url)}" data-act="open" data-url="${esc(url)}">${ICON.open}<span>${esc(opts.primary)}</span></a>
            <button class="btn" type="button" data-act="download" data-url="${esc(url)}">${ICON.download}<span>Download</span></button>
            <button class="btn icon" type="button" data-act="copy" data-url="${esc(url)}" aria-label="Copy link" title="Copy link">${ICON.copy}</button>
        </div>`
    }
    return `<span class="acts">
        <a class="ibtn" href="${esc(url)}" data-act="open" data-url="${esc(url)}" aria-label="Open" title="Open">${ICON.open}</a>
        <button class="ibtn" type="button" data-act="download" data-url="${esc(url)}" aria-label="Download" title="Download">${ICON.download}</button>
        <button class="ibtn" type="button" data-act="copy" data-url="${esc(url)}" aria-label="Copy link" title="Copy link">${ICON.copy}</button>
    </span>`
}

function headline(r: FindResult) {
    const lv = longerVersion(r)
    const orig = r.original
    const sim = r.longestSimilar
    const simNote = sim
        ? `<div class="note">
            <p><b class="num">${esc(len(sim.duration))}</b> under a similar title. May be a different show.</p>
            <p class="note-title" title="${esc(sim.title)}">“${esc(sim.title)}”</p>
            ${actions(sim.url)}
        </div>`
        : ""

    if (lv) {
        const c = lv.candidate
        const short = (orig!.duration! / c.duration!) * 100
        return `<section class="hero good">
            <h1 class="headline">There’s a longer version</h1>
            <p class="figure"><span class="num big">${esc(len(c.duration))}</span><span class="mult">${esc(lv.phrase)}</span></p>
            <div class="compare" aria-hidden="true">
                <div class="cmp"><span class="cmp-bar this" style="width:${short.toFixed(1)}%"></span><span class="cmp-label">This one <b>${esc(len(orig!.duration))}</b></span></div>
                <div class="cmp"><span class="cmp-bar long" style="width:100%"></span><span class="cmp-label">Longest <b>${esc(len(c.duration))}</b></span></div>
            </div>
            ${actions(c.url, { primary: "Open it" })}
        </section>${simNote}`
    }
    if (r.verdict === "looks-complete") {
        const n = r.candidates.length
        return `<section class="hero">
            <h1 class="headline">This looks like the whole thing</h1>
            <p class="figure"><span class="num big">${esc(len(orig?.duration))}</span></p>
            <p class="sub">${n > 1 ? `Checked ${n} versions and nothing is much longer.` : "No longer upload turned up."}</p>
        </section>${simNote}`
    }
    if (r.verdict === "listed" && r.longest) {
        return `<section class="hero">
            <h1 class="headline">Longest upload found</h1>
            <p class="figure"><span class="num big">${esc(len(r.longest.duration))}</span>${r.candidates.length > 1 ? `<span class="mult muted">${r.candidates.length} versions found</span>` : ""}</p>
            ${orig && !orig.duration ? `<p class="sub">${esc(siteName(orig.site))} didn’t tell us how long this video is, so here are the uploads by length.</p>` : ""}
            ${actions(r.longest.url, { primary: "Open it" })}
        </section>${simNote}`
    }
    if (r.verdict === "listed" && sim) return simNote
    return `<section class="hero">
        <h1 class="headline">No other uploads found</h1>
        <p class="sub">Try a shorter part of the title, or the show’s other name.</p>
    </section>`
}

function versionList(r: FindResult) {
    const list = r.candidates.filter((c) => c.duration != null)
    if (list.length < 1 || (list.length === 1 && list[0].isOriginal)) return ""
    const max = list[0].duration || 1
    const best = longerVersion(r)?.candidate
    const orig = r.original?.duration
    // Results arrive as copies (messages are cloned), so compare by id, not by reference.
    const rows = list.map((c, i) => row(c, i, max, !!best && c.site === best.site && c.id === best.id, orig)).join("")
    return `<section class="versions">
        <h2 class="section-title">Versions <span class="muted">longest first</span></h2>
        <ol class="ver-list">${rows}</ol>
    </section>`
}

function row(c: Candidate, i: number, max: number, isBest: boolean, orig: number | null | undefined) {
    const tag = c.isOriginal
        ? `<span class="tag this">This one</span>`
        : c.match === "same-title"
          ? `<span class="tag">Same title</span>`
          : `<span class="tag soft">Similar title</span>`
    const copies = `${c.copies} ${c.copies === 1 ? "copy" : "copies"}`
    const more =
        !c.isOriginal && orig && c.duration && c.duration > orig * 1.1 + 30 ? howMuchLonger(c.duration / orig, c.duration - orig).phrase : ""
    const meta = c.match === "similar-title" && !c.isOriginal ? `May be a different show · ${copies}` : [copies, more].filter(Boolean).join(" · ")
    const kind = c.isOriginal ? "this" : isBest ? "best" : c.match === "same-title" ? "same" : "similar"
    return `<li class="ver ${kind}" style="--i:${Math.min(i, 10)}">
        <div class="ver-top">
            <span class="len num">${esc(len(c.duration))}</span>
            ${tag}
            ${actions(c.url)}
        </div>
        <div class="bar"><span style="width:${(((c.duration ?? 0) / max) * 100).toFixed(1)}%"></span></div>
        <p class="ver-meta"><span>${esc(meta)}</span></p>
        <p class="ver-title" title="${esc(c.title)}">${esc(c.title)}</p>
    </li>`
}

function progress(job: Job) {
    const frac = job.total ? Math.min(0.94, job.done / job.total) : 0.04
    const words =
        job.stage === "reading" ? "Reading the video…" : job.total ? `${job.done} of ${job.total} searches done` : "Starting the search…"
    return `<section class="hero checking">
        <h1 class="headline">Looking for longer uploads</h1>
        <div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(frac * 100)}"><span style="transform:scaleX(${Math.max(0.04, frac).toFixed(3)})"></span></div>
        <p class="sub"><span class="progress-words">${esc(words)}</span><span class="muted"> · takes 5–20 seconds</span></p>
    </section>`
}

function errorBox(job: Job) {
    return `<section class="hero">
        <h1 class="headline">Couldn’t check this one</h1>
        <p class="sub">${esc(job.error || "Something went wrong.")}</p>
        <div class="hero-actions"><button class="btn" type="button" data-act="retry" data-key="${esc(job.key)}">Try again</button></div>
    </section>`
}

function emptyState() {
    return `<section class="empty">
        <div class="empty-art" aria-hidden="true"><span></span></div>
        <h1 class="headline">Open a video to check it</h1>
        <p class="sub">On Dailymotion and YouTube, FullCut checks each video for a longer upload and shows the length on the icon.</p>
        <p class="sub">Or look up any title or link above.</p>
    </section>`
}

function footer() {
    return `<footer class="foot"><a href="${APP_RELEASES}" target="_blank" rel="noreferrer">Get the FullCut app</a><span class="muted">to download in one click</span></footer>`
}

/* ------------------------------------------------------------------ screens */

function draw(id: string, html: string, enter = false) {
    shown = id
    view.replaceChildren(fragment(html))
    view.classList.toggle("enter", enter)
}

function renderJob(job: Job, back = false) {
    const id = `${job.key}:${job.status}`
    const r = job.result
    const backLink = back && tabId != null ? `<button class="back" type="button" data-act="back">${ICON.back}<span>This video</span></button>` : ""
    const orig = r?.original
    const card =
        orig || job.title
            ? nowCard(orig?.title ?? job.title, orig?.duration ?? job.duration, orig?.site ?? job.key.split(":")[0], thumbOf(orig), back ? "Looked up" : "You're watching")
            : ""

    if (job.status === "checking") {
        if (shown === id && view.querySelector(".meter")) {
            // Update in place so the meter glides instead of jumping.
            const frac = job.total ? Math.min(0.94, job.done / job.total) : 0.04
            const bar = view.querySelector<HTMLElement>(".meter span")!
            bar.style.transform = `scaleX(${Math.max(0.04, frac).toFixed(3)})`
            view.querySelector(".meter")!.setAttribute("aria-valuenow", String(Math.round(frac * 100)))
            view.querySelector(".progress-words")!.textContent =
                job.stage === "reading" ? "Reading the video…" : job.total ? `${job.done} of ${job.total} searches done` : "Starting the search…"
            const now = view.querySelector(".now")
            if (card && (!now || now.querySelector(".now-title")?.textContent === "Reading the video…")) {
                now?.remove()
                view.querySelector(".hero")!.before(fragment(card))
            }
        } else {
            draw(id, backLink + card + progress(job))
        }
        schedulePoll(job.key)
        return
    }
    if (shown === id) return
    if (job.status === "error") return draw(id, backLink + card + errorBox(job))
    draw(id, backLink + card + headline(r!) + versionList(r!) + footer(), true)
}

function schedulePoll(key: string) {
    clearTimeout(pollTimer)
    pollTimer = window.setTimeout(async () => {
        const job = await send<Job | null>({ type: "job", key }).catch(() => null)
        const still = screen.kind === "search" ? true : screen.tabId === tabId
        if (!still) return
        if (job) renderJob(job, screen.kind === "search")
        else if (screen.kind === "tab") void showTab()
    }, 250)
}

async function showTab() {
    screen = { kind: "tab", tabId }
    if (tabId == null) return draw("empty", emptyState() + footer())
    const state = await send<TabState>({ type: "tab-state", tabId }).catch(() => null)
    if (!state?.supported || !state.job) return draw("empty", emptyState() + footer())
    renderJob(state.job)
}

async function showSearch(query: string) {
    screen = { kind: "search", query }
    clearTimeout(pollTimer)
    const job = await send<Job>({ type: "find", input: query })
    renderJob(job, true)
}

/* ------------------------------------------------------------------ actions */

function openUrl(url: string) {
    if (tabId != null && screen.kind === "tab") chrome.tabs.update(tabId, { url })
    else chrome.tabs.create({ url })
    window.close()
}

async function copy(btn: HTMLElement, text: string) {
    try {
        await navigator.clipboard.writeText(text)
    } catch {
        const ta = Object.assign(document.createElement("textarea"), { value: text })
        document.body.append(ta)
        ta.select()
        document.execCommand("copy")
        ta.remove()
    }
    const before = [...btn.childNodes]
    btn.classList.add("copied")
    if (btn.classList.contains("ibtn") || btn.classList.contains("icon")) btn.replaceChildren(fragment(ICON.check))
    else btn.textContent = "Copied"
    setTimeout(() => {
        btn.replaceChildren(...before)
        btn.classList.remove("copied")
    }, 1400)
}

function download(btn: HTMLElement, url: string) {
    // Hand off to the desktop app. If it isn't installed nothing happens, so the help below stays useful.
    const a = Object.assign(document.createElement("a"), { href: downloadLink(url) })
    a.click()

    view.querySelector(".help")?.remove()
    const host = btn.closest(".ver, .hero, .note")!
    host.after(
        fragment(`<div class="help" role="status">
            <p class="help-title">Opening the FullCut app…</p>
            <p class="sub">Nothing happened? You may not have the app yet.</p>
            <a class="btn primary small" href="${APP_RELEASES}" target="_blank" rel="noreferrer">Get the app</a>
            <p class="sub">Or download it from a terminal:</p>
            <div class="cmd"><code>${esc(cliCommand(url))}</code><button class="ibtn" type="button" data-act="copy-cmd" data-url="${esc(url)}" aria-label="Copy command" title="Copy command">${ICON.copy}</button></div>
        </div>`),
    )
}

view.addEventListener("click", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]")
    if (!el) return
    const url = el.dataset.url ?? ""
    switch (el.dataset.act) {
        case "open":
            e.preventDefault()
            return openUrl(url)
        case "copy":
            return void copy(el, url)
        case "copy-cmd":
            return void copy(el, cliCommand(url))
        case "download":
            return download(el, url)
        case "back":
            input.value = ""
            return void showTab()
        case "retry":
            shown = ""
            return void send<Job>({ type: "retry", key: el.dataset.key }).then((job) => job && renderJob(job, screen.kind === "search"))
    }
})

form.addEventListener("submit", (e) => {
    e.preventDefault()
    const q = input.value.trim()
    if (q) void showSearch(q)
})

/* ------------------------------------------------------------------ start */

;(async () => {
    const params = new URLSearchParams(location.search)
    if (params.get("tab")) tabId = Number(params.get("tab"))
    else {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
        tabId = tab?.id ?? null
    }
    if (params.get("q")) {
        input.value = params.get("q")!
        return showSearch(input.value)
    }
    await showTab()
})()
