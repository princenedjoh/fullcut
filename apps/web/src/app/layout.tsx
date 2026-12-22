import type { Metadata, Viewport } from "next"
import { Archivo, JetBrains_Mono } from "next/font/google"
import Link from "next/link"
import { Logo } from "@/components/Logo"
import { SITE } from "@/lib/site"
import "./globals.css"

// Archivo, as in ntoma: normal width for text, the wide cut for headings.
const archivo = Archivo({ subsets: ["latin"], variable: "--font-sans", axes: ["wdth"], display: "swap" })
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", weight: ["400", "500"], display: "swap" })

const TITLE = "FullCut: find the full version of any video"

export const metadata: Metadata = {
    metadataBase: new URL(SITE.url),
    title: { default: TITLE, template: "%s · FullCut" },
    description: SITE.description,
    applicationName: "FullCut",
    openGraph: { type: "website", siteName: "FullCut", url: "/", title: TITLE, description: SITE.description },
    twitter: { card: "summary_large_image", title: TITLE, description: SITE.description },
}

export const viewport: Viewport = {
    themeColor: [
        { media: "(prefers-color-scheme: light)", color: "#FAFAF8" },
        { media: "(prefers-color-scheme: dark)", color: "#0E0E0F" },
    ],
    colorScheme: "light dark",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
    return (
        <html lang="en" className={`${archivo.variable} ${mono.variable}`}>
            <body>
                <header className="site-header">
                    <div className="wrap site-header__row">
                        <Link href="/" className="brand" aria-label="FullCut home">
                            <Logo size={26} />
                            <span>FullCut</span>
                        </Link>
                        <nav className="site-nav" aria-label="Main">
                            <Link href="/#how">How it works</Link>
                            <Link href="/#get">Get the app</Link>
                            <Link href="/api">API</Link>
                        </nav>
                    </div>
                </header>
                {children}
                <footer className="site-footer">
                    <div className="wrap site-footer__row">
                        <p>FullCut only finds videos. Downloading happens in the app, on your own computer.</p>
                        <p className="site-footer__links">
                            <a href={SITE.repo}>GitHub</a>
                            <Link href="/api">API</Link>
                            <span>MIT licence</span>
                        </p>
                    </div>
                </footer>
            </body>
        </html>
    )
}
