/** The FullCut mark: a play button over a timeline filled end to end. Same shapes as brand/logo.svg. */
export function Logo({ size = 28 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 1024 1024" aria-hidden="true" className="logo">
            <rect width="1024" height="1024" rx="228" fill="var(--accent)" />
            <path d="M404 300 L724 480 L404 660 Z" fill="#fff" stroke="#fff" strokeWidth="36" strokeLinejoin="round" />
            <rect x="236" y="756" width="552" height="44" rx="22" fill="#fff" />
            <rect x="236" y="724" width="44" height="108" rx="22" fill="#fff" />
            <rect x="744" y="724" width="44" height="108" rx="22" fill="#fff" />
        </svg>
    )
}
