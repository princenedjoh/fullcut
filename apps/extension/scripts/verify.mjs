// Loads dist/chrome into a real Chromium, opens the test videos and checks the badge, popup and chip.
// Saves screenshots to screenshots/. Run `npm run build` first.
// Usage: node scripts/verify.mjs   (CHROMIUM=/path/to/chrome to pick a browser, HEADED=1 to watch)
import { chromium } from "playwright"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const ext = join(root, "dist", "chrome")
const shots = join(root, "screenshots")
await mkdir(shots, { recursive: true })

const PART = "https://www.dailymotion.com/video/xc6ro92" // 14:57, a 45:09 same-title upload exists
const LONG = "https://www.dailymotion.com/video/xc6lmn2" // 1:34:06, a 1:57:29 upload exists

const profile = await mkdtemp(join(tmpdir(), "fullcut-verify-"))
const ctx = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROMIUM || undefined,
    headless: !process.env.HEADED,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
})

const results = []
const check = (name, ok, detail = "") => {
    results.push({ name, ok })
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`)
}

try {
    let [worker] = ctx.serviceWorkers()
    worker ??= await ctx.waitForEvent("serviceworker", { timeout: 15000 })
    const id = new URL(worker.url()).host
    console.log("extension id", id)

    async function badgeFor(url, exact = false) {
        return worker.evaluate(async ([u, exact]) => {
            const [tab] = await chrome.tabs.query({ url: exact ? u : u + "*" })
            return tab ? { tabId: tab.id, text: await chrome.action.getBadgeText({ tabId: tab.id }) } : null
        }, [url, exact])
    }

    async function waitBadge(url) {
        const t = Date.now()
        let b = null
        while (Date.now() - t < 45000) {
            b = await badgeFor(url)
            if (b && b.text && b.text !== "…") return { ...b, ms: Date.now() - t }
            await new Promise((r) => setTimeout(r, 500))
        }
        return b
    }

    async function dismissConsent(page) {
        for (const label of ["Agree", "Accept", "Accept all", "I agree", "Continue"]) {
            const btn = page.getByRole("button", { name: label, exact: true })
            if (await btn.count().catch(() => 0)) await btn.first().click({ timeout: 2000 }).catch(() => {})
        }
    }

    async function popupShot(tabId, file, scheme = "light", height = 600) {
        const page = await ctx.newPage()
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" })
        await page.setViewportSize({ width: 360, height })
        await page.goto(`chrome-extension://${id}/popup.html?tab=${tabId}`)
        await page.waitForSelector(".hero:not(.checking)", { timeout: 45000 })
        await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))
        await page.waitForTimeout(400)
        await page.screenshot({ path: join(shots, file), fullPage: false })
        return page
    }

    /* -------- 1. A 14:57 part: badge, chip, popup */
    const tab = await ctx.newPage()
    await tab.goto(PART, { waitUntil: "domcontentloaded" })
    await dismissConsent(tab)
    const b1 = await waitBadge(PART)
    check("badge on the 14:57 part", b1?.text === "3×", `badge "${b1?.text}" after ${b1?.ms} ms`)

    const chip = tab.locator("#fullcut-chip-host")
    await chip.waitFor({ timeout: 20000 }).catch(() => {})
    const chipText = (await chip.count()) ? await chip.evaluate((h) => h.shadowRoot?.querySelector(".chip")?.textContent?.replace(/\s+/g, " ").trim()) : ""
    check("in-page chip", /Longer version: 45:09/.test(chipText ?? ""), chipText)
    const floating = (await chip.count()) ? await chip.evaluate((h) => !!h.shadowRoot?.querySelector(".floating")) : true
    check("chip sits under the title (not floating)", !floating)
    if (await chip.count()) {
        await tab.waitForTimeout(600)
        // Crop to the video info column so the shot reads well on its own.
        const box = await tab.evaluate(() => {
            const host = document.getElementById("fullcut-chip-host")
            const panel = host?.closest('[class*="VideoInfoDesktop"]')?.parentElement ?? host?.parentElement
            const r = (panel ?? host).getBoundingClientRect()
            return { x: r.x, y: r.y, width: r.width, height: r.height }
        })
        const pad = 16
        await tab.screenshot({
            path: join(shots, "chip-on-page.png"),
            clip: { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: box.width + pad * 2, height: Math.min(box.height + pad * 2, 420) },
        })
        await tab.screenshot({ path: join(shots, "chip-on-page-full.png") })
    }

    const p1 = await popupShot(b1.tabId, "popup-longer-found.png")
    const headline = await p1.locator(".headline").first().textContent()
    const figure = await p1.locator(".figure").first().textContent()
    check("popup headline", /longer version/i.test(headline) && /45:09/.test(figure) && /3× longer/.test(figure), `${headline} | ${figure.trim()}`)
    const lens = await p1.locator(".ver .len").allTextContents()
    check("versions longest first", lens.length > 2 && lens[0] === "1:34:28", lens.join(", "))
    check("similar title flagged", (await p1.locator(".note").textContent())?.includes("1:34:28") ?? false)
    await p1.setViewportSize({ width: 360, height: 1200 })
    await p1.screenshot({ path: join(shots, "popup-longer-found-full.png"), fullPage: true })
    await p1.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
    await p1.setViewportSize({ width: 360, height: 600 })
    await p1.waitForTimeout(200)
    await p1.screenshot({ path: join(shots, "popup-longer-found-dark.png") })

    // Download: hands off to fullcut:// and shows the fallback.
    await p1.locator(".hero [data-act=download]").click()
    const help = await p1.locator(".help").textContent()
    check("download fallback shown", /Get the app/.test(help) && help.includes(`npx fullcut get "`), help.replace(/\s+/g, " ").trim().slice(0, 90))
    await p1.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" })
    await p1.screenshot({ path: join(shots, "popup-download-help.png") })
    await p1.close()

    // Cache: a second visit is instant.
    const t0 = Date.now()
    await tab.reload({ waitUntil: "domcontentloaded" })
    const again = await waitBadge(PART)
    check("cached result on revisit", again?.text === "3×", `${Date.now() - t0} ms incl. page load`)

    /* -------- 2. A 1:34:06 video with a 1:57:29 upload */
    await tab.goto(LONG, { waitUntil: "domcontentloaded" })
    const b2 = await waitBadge(LONG)
    check("badge on the 1:34:06 video", b2?.text === "+23m", `badge "${b2?.text}"`)
    const p2 = await popupShot(b2.tabId, "popup-longer-found-2.png")
    const fig2 = await p2.locator(".figure").first().textContent()
    check("popup for 1:34:06", /1:57:29/.test(fig2), fig2.trim())
    await p2.close()

    /* -------- 3. Search box */
    const s = await ctx.newPage()
    await s.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" })
    await s.setViewportSize({ width: 360, height: 600 })
    await s.goto(`chrome-extension://${id}/popup.html?tab=${b2.tabId}`)
    await s.waitForSelector(".hero:not(.checking)")
    await s.fill("#q", "Betrayed by Three Wolves Claimed by an SSS-Rank Serpent")
    await s.press("#q", "Enter")
    await s.waitForSelector(".back", { timeout: 5000 })
    await s.waitForSelector(".hero:not(.checking), .note", { timeout: 45000 })
    await s.waitForTimeout(400)
    const sFig = await s.locator(".figure").first().textContent().catch(() => "")
    check("search by title", /1:34:28|45:09/.test(sFig ?? ""), sFig?.trim())
    await s.screenshot({ path: join(shots, "popup-search.png") })
    await s.close()

    /* -------- 4. A page FullCut doesn't check */
    const other = await ctx.newPage()
    await other.goto("https://www.dailymotion.com/", { waitUntil: "domcontentloaded" })
    const ob = await badgeFor("https://www.dailymotion.com/", true)
    const e = await ctx.newPage()
    await e.setViewportSize({ width: 360, height: 400 })
    await e.goto(`chrome-extension://${id}/popup.html?tab=${ob?.tabId ?? -1}`)
    await e.waitForSelector(".empty")
    check("empty state off video pages", (await e.locator(".empty .headline").textContent()).includes("Open a video"))
    await e.screenshot({ path: join(shots, "popup-empty.png") })
} finally {
    await ctx.close()
    await rm(profile, { recursive: true, force: true })
}

const failed = results.filter((r) => !r.ok)
console.log(failed.length ? `\n${failed.length} check(s) failed` : `\nall ${results.length} checks passed`)
process.exit(failed.length ? 1 : 0)
