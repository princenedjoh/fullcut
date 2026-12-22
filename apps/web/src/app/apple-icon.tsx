import { ImageResponse } from "next/og"

export const size = { width: 180, height: 180 }
export const contentType = "image/png"

// The brand mark, full bleed: iOS rounds the corners itself.
export default function AppleIcon() {
    return new ImageResponse(
        (
            <svg width="180" height="180" viewBox="0 0 1024 1024">
                <rect width="1024" height="1024" fill="#FF5A36" />
                <path d="M404 300 L724 480 L404 660 Z" fill="#fff" stroke="#fff" strokeWidth="36" strokeLinejoin="round" />
                <rect x="236" y="756" width="552" height="44" rx="22" fill="#fff" />
                <rect x="236" y="724" width="44" height="108" rx="22" fill="#fff" />
                <rect x="744" y="724" width="44" height="108" rx="22" fill="#fff" />
            </svg>
        ),
        size,
    )
}
