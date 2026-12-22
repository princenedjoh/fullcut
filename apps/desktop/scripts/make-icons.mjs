/**
 * Makes every app icon electron-builder needs from brand/logo.svg:
 *   build/icon.icns       macOS (drawn on Apple's icon grid: 824px body on a 1024 canvas, soft shadow)
 *   build/icon.ico        Windows (16 to 256)
 *   build/icons/*.png     Linux (16 to 1024)
 *   build/icon.png        1024px fallback
 *   resources/icon.png    window icon on Linux
 *
 * Run with `npm run icons`. The results are committed, so builds don't need sharp.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const svg = await readFile(join(root, "../../brand/logo.svg"))
const build = join(root, "build")
await mkdir(join(build, "icons"), { recursive: true })
await mkdir(join(root, "resources"), { recursive: true })

/** The logo as-is (full bleed, its own rounded corners), at any size. */
const flat = (size) => sharp(svg, { density: Math.max(72, (72 * size) / 1024) * 4 }).resize(size, size).png().toBuffer()

/** macOS: the body sits inside the canvas with room for a shadow, like every other Mac app icon. */
async function macIcon(size) {
    const canvas = 1024
    const body = 824
    const offset = (canvas - body) / 2
    const logo = await flat(body)
    const shadowShape = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas}" height="${canvas}"><rect x="${offset}" y="${offset + 12}" width="${body}" height="${body}" rx="${(228 * body) / 1024}" fill="black" fill-opacity="0.32"/></svg>`,
    )
    const shadow = await sharp(shadowShape).blur(14).png().toBuffer()
    const full = await sharp({ create: { width: canvas, height: canvas, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite([
            { input: shadow, left: 0, top: 0 },
            { input: logo, left: offset, top: offset },
        ])
        .png()
        .toBuffer()
    return size === canvas ? full : sharp(full).resize(size, size).png().toBuffer()
}

/* ---------------------------------------------------------------- Linux + fallback */

for (const size of [16, 24, 32, 48, 64, 128, 256, 512, 1024]) {
    await writeFile(join(build, "icons", `${size}x${size}.png`), await flat(size))
}
await writeFile(join(build, "icon.png"), await flat(1024))
await writeFile(join(root, "resources", "icon.png"), await flat(512))

/* ---------------------------------------------------------------- Windows .ico (PNG entries) */

{
    const sizes = [16, 24, 32, 48, 64, 128, 256]
    const images = await Promise.all(sizes.map(flat))
    const header = Buffer.alloc(6)
    header.writeUInt16LE(0, 0)
    header.writeUInt16LE(1, 2)
    header.writeUInt16LE(sizes.length, 4)
    const dir = Buffer.alloc(16 * sizes.length)
    let offset = 6 + dir.length
    sizes.forEach((s, i) => {
        const e = i * 16
        dir.writeUInt8(s >= 256 ? 0 : s, e)
        dir.writeUInt8(s >= 256 ? 0 : s, e + 1)
        dir.writeUInt8(0, e + 2)
        dir.writeUInt8(0, e + 3)
        dir.writeUInt16LE(1, e + 4)
        dir.writeUInt16LE(32, e + 6)
        dir.writeUInt32LE(images[i].length, e + 8)
        dir.writeUInt32LE(offset, e + 12)
        offset += images[i].length
    })
    await writeFile(join(build, "icon.ico"), Buffer.concat([header, dir, ...images]))
}

/* ---------------------------------------------------------------- macOS .icns (PNG entries) */

{
    const entries = [
        ["icp4", 16],
        ["icp5", 32],
        ["icp6", 64],
        ["ic07", 128],
        ["ic08", 256],
        ["ic09", 512],
        ["ic10", 1024],
        ["ic11", 32],
        ["ic12", 64],
        ["ic13", 256],
        ["ic14", 512],
    ]
    const cache = new Map()
    const chunks = []
    for (const [type, size] of entries) {
        if (!cache.has(size)) cache.set(size, await macIcon(size))
        const data = cache.get(size)
        const head = Buffer.alloc(8)
        head.write(type, 0, "ascii")
        head.writeUInt32BE(data.length + 8, 4)
        chunks.push(head, data)
    }
    const body = Buffer.concat(chunks)
    const head = Buffer.alloc(8)
    head.write("icns", 0, "ascii")
    head.writeUInt32BE(body.length + 8, 4)
    await writeFile(join(build, "icon.icns"), Buffer.concat([head, body]))
    await writeFile(join(build, "icon-mac.png"), cache.get(1024))
}

console.log("Icons written to build/ and resources/.")
