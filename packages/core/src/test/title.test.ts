import { test } from "node:test"
import assert from "node:assert/strict"
import { classifyMatch, cleanTitle, formatDuration, partNumber, searchQueries } from "../title.js"
import { dailymotionId, youtubeId } from "../sites.js"
import { findFullVersions } from "../finder.js"
import type { SearchProvider, Video } from "../types.js"

const base = "Betrayed by Three Wolves, Claimed by an SSS-Rank Serpent"

test("cleanTitle strips re-upload noise", () => {
    assert.equal(cleanTitle(`${base} - FULL ✅`), "betrayed by three wolves claimed by an sss rank serpent")
    assert.equal(cleanTitle(`${base} | Full Short Drama (Eng Sub)`), "betrayed by three wolves claimed by an sss rank serpent")
    assert.equal(cleanTitle("My Parents Regretted It After I Left ｜ Full Short Drama ｜ English Sub 2026"), "my parents regretted it after i left")
    assert.equal(cleanTitle("Ditched by wolves claimed by the serpent #englishsub #fullmovie"), "ditched by wolves claimed by the serpent")
})

test("classifyMatch: same title, renamed drama, unrelated", () => {
    assert.equal(classifyMatch(base, `${base} - Full Drama English Subtitles`)?.match, "same-title")
    assert.equal(classifyMatch(base, "Betrayed By Three Wolves, Claimed By An Sss-Rank Serpent - FULL ✅")?.match, "same-title")
    assert.equal(classifyMatch(base, "Ditched By Wolves Claimed By The Serpent: Full Series")?.match, "similar-title")
    assert.equal(classifyMatch(base, "My Parents Regretted It After I Left"), null)
    assert.equal(classifyMatch(base, "Wolves documentary"), null)
})

test("partNumber", () => {
    assert.equal(partNumber("Some Drama Part 2"), 2)
    assert.equal(partNumber("Some Drama Ep. 12 HD"), 12)
    assert.equal(partNumber("Some Drama Full Episodes"), undefined)
    assert.equal(partNumber("Total: 45 episodes"), undefined)
})

test("searchQueries gives the clean title and its distinctive words", () => {
    const q = searchQueries(base)
    assert.equal(q[0], "betrayed by three wolves claimed by an sss rank serpent")
    assert.ok(q.length >= 2)
})

test("ids from links", () => {
    assert.equal(dailymotionId("https://www.dailymotion.com/video/xc6ro92"), "xc6ro92")
    assert.equal(dailymotionId("https://dai.ly/xc6ro92"), "xc6ro92")
    assert.equal(youtubeId("https://youtu.be/dQw4w9WgXcQ?t=3"), "dQw4w9WgXcQ")
    assert.equal(youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=x"), "dQw4w9WgXcQ")
})

test("formatDuration", () => {
    assert.equal(formatDuration(897), "14:57")
    assert.equal(formatDuration(5669), "1:34:29")
    assert.equal(formatDuration(null), "?")
})

test("finder groups re-uploads by length and finds the longest", async () => {
    const v = (id: string, title: string, duration: number): Video => ({ id, site: "test", url: `https://x/${id}`, title, duration })
    const original = v("o", base, 897)
    const fake: SearchProvider = {
        site: "test",
        async search() {
            return [
                v("a", `${base} - FULL ✅`, 897),
                v("b", `${base} - FULL ✅`, 898),
                v("c", `${base} - Full Drama English Subtitles`, 2710),
                v("d", `${base} | Full Short Drama (Eng Sub)`, 2709),
                v("e", "Ditched By Wolves Claimed By The Serpent: Full Series", 5669),
                v("f", "Cooking pasta", 9000),
            ]
        },
    }
    const r = await findFullVersions(original, { providers: [fake] })
    assert.equal(r.verdict, "longer-found")
    assert.equal(r.longest?.duration, 2710)
    assert.equal(r.longest?.copies, 2)
    assert.equal(r.longestSimilar?.id, "e")
    const orig = r.candidates.find((c) => c.isOriginal)
    assert.equal(orig?.copies, 3)
    assert.ok(!r.candidates.some((c) => c.id === "f"))
})

test("finder says looks-complete when nothing is longer", async () => {
    const original: Video = { id: "o", site: "test", url: "x", title: base, duration: 2710 }
    const fake: SearchProvider = { site: "test", search: async () => [{ ...original, id: "z", duration: 2709 }] }
    const r = await findFullVersions(original, { providers: [fake] })
    assert.equal(r.verdict, "looks-complete")
})
