// Builds dist/chrome and dist/firefox, plus store-ready zips in dist/.
// Usage: node scripts/build.mjs [--watch]
import { build, context } from "esbuild"
import { zipSync } from "fflate"
import sharp from "sharp"
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8"))
const logo = resolve(root, "../../brand/logo.svg")
const core = resolve(root, "../../packages/core/src/index.ts")
const watch = process.argv.includes("--watch")

const SIZES = [16, 32, 48, 128]
const icons = Object.fromEntries(SIZES.map((s) => [s, `icons/icon-${s}.png`]))

const description = "See when a video has a longer upload. Finds the full version of short dramas re-uploaded in parts."

/** Only these sites. Each one is explained in README.md. */
const hostPermissions = ["https://www.dailymotion.com/*", "https://api.dailymotion.com/*", "https://www.youtube.com/*", "https://vimeo.com/*"]

function manifest(target) {
    const m = {
        manifest_version: 3,
        name: "FullCut",
        version: pkg.version,
        description,
        homepage_url: "https://github.com/princenedjoh/fullcut",
        icons,
        action: { default_title: "FullCut", default_popup: "popup.html", default_icon: icons },
        permissions: ["storage"],
        host_permissions: hostPermissions,
        content_scripts: [
            {
                matches: ["https://www.dailymotion.com/*", "https://www.youtube.com/*"],
                js: ["content.js"],
                run_at: "document_idle",
            },
        ],
    }
    if (target === "chrome") {
        m.background = { service_worker: "background.js" }
        m.minimum_chrome_version = "116"
    } else {
        m.background = { scripts: ["background.js"] }
        m.browser_specific_settings = {
            gecko: {
                id: "fullcut@princenedjoh.github.io",
                strict_min_version: "140.0",
                // Video titles are sent to Dailymotion's search to find other uploads.
                data_collection_permissions: { required: ["websiteContent"] },
            },
            gecko_android: { strict_min_version: "142.0" },
        }
    }
    return m
}

async function makeIcons(dir) {
    await mkdir(join(dir, "icons"), { recursive: true })
    const svg = await readFile(logo)
    await Promise.all(
        SIZES.map((s) =>
            sharp(svg, { density: Math.max(72, (s / 1024) * 72 * 8) })
                .resize(s, s)
                .png()
                .toFile(join(dir, icons[s])),
        ),
    )
}

async function filesIn(dir) {
    const out = []
    for (const name of await readdir(dir)) {
        const p = join(dir, name)
        if ((await stat(p)).isDirectory()) out.push(...(await filesIn(p)))
        else out.push(p)
    }
    return out
}

async function zip(dir, file) {
    const entries = {}
    for (const f of await filesIn(dir)) entries[relative(dir, f).split("\\").join("/")] = await readFile(f)
    await writeFile(file, zipSync(entries, { level: 9 }))
}

const targets = {
    chrome: { target: ["chrome116"] },
    firefox: { target: ["firefox140"] },
}

await rm(join(root, "dist"), { recursive: true, force: true })

for (const [name, opts] of Object.entries(targets)) {
    const out = join(root, "dist", name)
    await mkdir(out, { recursive: true })
    const config = {
        entryPoints: ["background", "popup", "content"].map((e) => join(root, "src", `${e}.ts`)),
        outdir: out,
        bundle: true,
        format: "iife",
        target: opts.target,
        // Readable output: store reviewers (Firefox especially) read the bundled code.
        minify: false,
        legalComments: "none",
        alias: { "@fullcut/core": core },
        logLevel: "warning",
    }
    if (watch) await (await context(config)).watch()
    else await build(config)
    await cp(join(root, "src", "popup.html"), join(out, "popup.html"))
    await cp(join(root, "src", "popup.css"), join(out, "popup.css"))
    await makeIcons(out)
    await writeFile(join(out, "manifest.json"), JSON.stringify(manifest(name), null, 2) + "\n")
    if (!watch) await zip(out, join(root, "dist", `fullcut-${name}-${pkg.version}.zip`))
    console.log(`built dist/${name}`)
}
if (!watch) console.log(`zips: dist/fullcut-chrome-${pkg.version}.zip, dist/fullcut-firefox-${pkg.version}.zip`)
