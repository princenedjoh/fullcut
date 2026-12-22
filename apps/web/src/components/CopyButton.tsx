"use client"

import { useEffect, useState } from "react"

/** Copies `text` (or the current page address) and says so for a moment. */
export function CopyButton({ text, label = "Copy", className = "btn btn--quiet" }: { text?: string; label?: string; className?: string }) {
    const [copied, setCopied] = useState(false)

    useEffect(() => {
        if (!copied) return
        const t = setTimeout(() => setCopied(false), 1600)
        return () => clearTimeout(t)
    }, [copied])

    async function copy() {
        try {
            await navigator.clipboard.writeText(text ?? window.location.href)
            setCopied(true)
        } catch {
            // Clipboard blocked; nothing useful to say.
        }
    }

    return (
        <button type="button" className={className} onClick={copy} data-copied={copied || undefined}>
            <span className="copy-label" aria-live="polite">
                {copied ? "Copied" : label}
            </span>
        </button>
    )
}
