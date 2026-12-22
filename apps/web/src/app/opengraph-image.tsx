import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"

export const alt = "FullCut: a 14:57 “FULL” upload next to the 45:09 whole thing"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

const ACCENT = "#FF5A36"
const BG = "#0E0E0F"
const TEXT = "#F2F2F0"
const MUTED = "#9A9A9E"

function Mark({ size: s }: { size: number }) {
    return (
        <svg width={s} height={s} viewBox="0 0 1024 1024">
            <rect width="1024" height="1024" rx="228" fill={ACCENT} />
            <path d="M404 300 L724 480 L404 660 Z" fill="#fff" stroke="#fff" strokeWidth="36" strokeLinejoin="round" />
            <rect x="236" y="756" width="552" height="44" rx="22" fill="#fff" />
            <rect x="236" y="724" width="44" height="108" rx="22" fill="#fff" />
            <rect x="744" y="724" width="44" height="108" rx="22" fill="#fff" />
        </svg>
    )
}

function Track({ label, length, share, color, dim }: { label: string; length: string; share: number; color: string; dim?: boolean }) {
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span style={{ fontSize: 28, fontWeight: 500, color: MUTED }}>{label}</span>
                <span style={{ fontSize: dim ? 48 : 72, fontWeight: 700, color: dim ? MUTED : TEXT, letterSpacing: -2 }}>{length}</span>
            </div>
            <div style={{ display: "flex", height: 20, borderRadius: 999, background: "rgba(255,255,255,0.08)" }}>
                <div style={{ width: `${share * 100}%`, height: 20, borderRadius: 999, background: color }} />
            </div>
        </div>
    )
}

export default async function OpengraphImage() {
    // Inter (SIL Open Font License), stored in assets/ because the image renderer can't read woff2.
    const [medium, bold] = await Promise.all([
        readFile(join(process.cwd(), "assets/Inter-500.ttf")),
        readFile(join(process.cwd(), "assets/Inter-700.ttf")),
    ])
    return new ImageResponse(
        (
            <div
                style={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    padding: "64px 80px",
                    background: BG,
                    color: TEXT,
                    fontFamily: "Inter",
                }}
            >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
                        <Mark size={56} />
                        <span style={{ fontSize: 36, fontWeight: 700, letterSpacing: -1 }}>FullCut</span>
                    </div>
                    <span style={{ fontSize: 26, fontWeight: 500, color: MUTED }}>fullcut.nedjoh.com</span>
                </div>
                <span style={{ fontSize: 68, fontWeight: 700, letterSpacing: -2.5, lineHeight: 1.04, maxWidth: 900 }}>
                    Find the whole video, not just part one.
                </span>
                <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
                    <Track label="The “FULL” upload you found" length="14:57" share={0.331} color="rgba(154,154,158,0.6)" dim />
                    <Track label="The whole thing" length="45:09" share={1} color={ACCENT} />
                </div>
            </div>
        ),
        {
            ...size,
            fonts: [
                { name: "Inter", data: medium, weight: 500, style: "normal" },
                { name: "Inter", data: bold, weight: 700, style: "normal" },
            ],
        },
    )
}
