/**
 * electron-builder `beforePack` hook.
 *
 * ffmpeg-static downloads one ffmpeg, for the machine running `npm install`. Before each
 * package is made, put the ffmpeg for *that package's* system and chip in its place, so an
 * arm64 Mac build made on an Intel Mac (or the other way round) gets a working ffmpeg.
 * Binaries come from ffmpeg-static's own releases and are cached in build/.ffmpeg-cache.
 */
const fs = require("node:fs")
const path = require("node:path")
const zlib = require("node:zlib")

const ARCH = { 0: "ia32", 1: "x64", 2: "arm", 3: "arm64" }
const pkgDir = path.dirname(require.resolve("ffmpeg-static/package.json"))
const cacheDir = path.join(__dirname, "..", "build", ".ffmpeg-cache")
const marker = path.join(pkgDir, ".fullcut-target")

const binName = (platform) => (platform === "win32" ? "ffmpeg.exe" : "ffmpeg")
const installedTarget = () => (fs.existsSync(marker) ? fs.readFileSync(marker, "utf8").trim() : `${process.platform}-${process.arch}`)

async function fetchBinary(platform, arch) {
    const dest = path.join(cacheDir, `${platform}-${arch}`, binName(platform))
    if (fs.existsSync(dest)) return dest
    const meta = require("ffmpeg-static/package.json")["ffmpeg-static"]
    const release = process.env[meta["binary-release-tag-env-var"]] || meta["binary-release-tag"]
    const base = process.env[meta["binaries-url-env-var"]] || "https://github.com/eugeneware/ffmpeg-static/releases/download"
    const url = `${base}/${release}/ffmpeg-${platform}-${arch}.gz`
    console.log(`  • fetching ffmpeg for ${platform}-${arch}`)
    const res = await fetch(url, { redirect: "follow" })
    if (!res.ok) throw new Error(`Couldn't download ffmpeg for ${platform}-${arch}: ${res.status} ${url}`)
    const data = zlib.gunzipSync(Buffer.from(await res.arrayBuffer()))
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.writeFileSync(dest, data, { mode: 0o755 })
    return dest
}

/** Keep a copy of what npm installed, so it can be put back after the build. */
function rememberInstalled() {
    const target = installedTarget()
    const [platform] = target.split("-")
    const src = path.join(pkgDir, binName(platform))
    const dest = path.join(cacheDir, target, binName(platform))
    if (fs.existsSync(src) && !fs.existsSync(dest)) {
        fs.mkdirSync(path.dirname(dest), { recursive: true })
        fs.copyFileSync(src, dest)
        fs.chmodSync(dest, 0o755)
    }
}

async function useTarget(platform, arch) {
    const target = `${platform}-${arch}`
    if (installedTarget() === target && fs.existsSync(path.join(pkgDir, binName(platform)))) return
    rememberInstalled()
    const src = await fetchBinary(platform, arch)
    for (const name of ["ffmpeg", "ffmpeg.exe"]) fs.rmSync(path.join(pkgDir, name), { force: true })
    fs.copyFileSync(src, path.join(pkgDir, binName(platform)))
    fs.chmodSync(path.join(pkgDir, binName(platform)), 0o755)
    fs.writeFileSync(marker, target)
}

exports.default = async function beforePack(context) {
    const arch = ARCH[context.arch]
    if (!arch) throw new Error(`No ffmpeg for this chip (${context.arch}). Build mac targets per chip, not universal.`)
    await useTarget(context.electronPlatformName, arch)
}

exports.useTarget = useTarget
