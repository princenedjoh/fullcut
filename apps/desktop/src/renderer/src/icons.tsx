import type { SVGProps } from "react"

type P = SVGProps<SVGSVGElement> & { size?: number }

const Svg = ({ size = 16, children, ...rest }: P) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...rest}
    >
        {children}
    </svg>
)

export const SearchIcon = (p: P) => (
    <Svg {...p}>
        <circle cx="11" cy="11" r="6.5" />
        <path d="m20 20-4.2-4.2" />
    </Svg>
)

export const LinkIcon = (p: P) => (
    <Svg {...p}>
        <path d="M10 13.5a4 4 0 0 0 5.7.3l2.8-2.8a4 4 0 0 0-5.7-5.7l-1.3 1.3" />
        <path d="M14 10.5a4 4 0 0 0-5.7-.3l-2.8 2.8a4 4 0 0 0 5.7 5.7l1.3-1.3" />
    </Svg>
)

export const DownloadIcon = (p: P) => (
    <Svg {...p}>
        <path d="M12 4v11" />
        <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
        <path d="M5 19.5h14" />
    </Svg>
)

export const ExternalIcon = (p: P) => (
    <Svg {...p}>
        <path d="M14 5h5v5" />
        <path d="M19 5 11 13" />
        <path d="M18 14v4a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 18V7.5A1.5 1.5 0 0 1 6.5 6H10" />
    </Svg>
)

export const CloseIcon = (p: P) => (
    <Svg {...p}>
        <path d="M7 7l10 10M17 7 7 17" />
    </Svg>
)

export const FolderIcon = (p: P) => (
    <Svg {...p}>
        <path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5Z" />
    </Svg>
)

export const CheckIcon = (p: P) => (
    <Svg {...p}>
        <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Svg>
)

export const RetryIcon = (p: P) => (
    <Svg {...p}>
        <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
        <path d="M4.5 4.5v4h4" />
    </Svg>
)

export const InfoIcon = (p: P) => (
    <Svg {...p}>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 11v5" />
        <path d="M12 8h.01" />
    </Svg>
)

export const AlertIcon = (p: P) => (
    <Svg {...p}>
        <path d="M12 4 21 19.5H3Z" />
        <path d="M12 10v4" />
        <path d="M12 17h.01" />
    </Svg>
)

export const MusicIcon = (p: P) => (
    <Svg {...p}>
        <path d="M9 18V6l10-2v12" />
        <circle cx="6.5" cy="18" r="2.5" />
        <circle cx="16.5" cy="16" r="2.5" />
    </Svg>
)

export const PlayIcon = (p: P) => (
    <Svg {...p}>
        <path d="M8 5.5v13l10.5-6.5Z" fill="currentColor" />
    </Svg>
)

/** The FullCut mark: a play button over a timeline filled end to end. */
export const Logo = ({ size = 64 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 1024 1024" aria-hidden="true">
        <rect width="1024" height="1024" rx="228" fill="var(--accent)" />
        <path d="M404 300 L724 480 L404 660 Z" fill="#fff" stroke="#fff" strokeWidth="36" strokeLinejoin="round" />
        <rect x="236" y="756" width="552" height="44" rx="22" fill="#fff" />
        <rect x="236" y="724" width="44" height="108" rx="22" fill="#fff" />
        <rect x="744" y="724" width="44" height="108" rx="22" fill="#fff" />
    </svg>
)

export const Spinner = ({ size = 14 }: { size?: number }) => (
    <svg className="spinner" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.5" />
        <path d="M12 3a9 9 0 0 1 9 9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
)
