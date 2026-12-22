import Image from "next/image"
import { Suspense, type CSSProperties } from "react"
import { CopyButton } from "@/components/CopyButton"
import { examplePlayer } from "@/components/Example"
import { Finder } from "@/components/Finder"
import { SearchForm } from "@/components/SearchForm"
import { DownloadIcon } from "@/components/Icons"
import { Player } from "@/components/Player"
import { SITE } from "@/lib/site"
import desktopLight from "../../public/shots/desktop-light.png"
import desktopDark from "../../public/shots/desktop-dark.png"
import extension from "../../public/shots/extension.png"

function Intro() {
    return (
        <>
            <h1>Find the whole video, not just part one</h1>
            <p className="hero__sub">
                Short dramas get uploaded as &ldquo;FULL&rdquo; when they&rsquo;re really one 15-minute part. Paste the link and
                FullCut finds the longest upload of the same thing.
            </p>
        </>
    )
}

function HeroFallback() {
    // Same shape as the real hero, shown until the page reads the address bar.
    return (
        <section className="hero wrap">
            <div className="hero__text">
                <Intro />
                <SearchForm />
                <p className="examples">&nbsp;</p>
            </div>
            <div className="hero__stage">
                <Player {...examplePlayer()} />
            </div>
        </section>
    )
}

/** Small timeline drawings for "How it works", in the same style as the player. */
function SplitDrawing() {
    return (
        <div className="draw" aria-hidden="true">
            <div className="draw__lane draw__lane--split">
                {["0:00", "15:03", "30:06"].map((start) => (
                    <span key={start} className="draw__piece">
                        <span>FULL</span>
                    </span>
                ))}
            </div>
            <div className="draw__scale">
                <span>0:00</span>
                <span>45:09</span>
            </div>
        </div>
    )
}

function PiecesDrawing() {
    return (
        <div className="draw" aria-hidden="true">
            <div className="draw__lane draw__lane--pieces">
                {Array.from({ length: 30 }, (_, i) => (
                    <span key={i} style={{ "--i": i } as CSSProperties} />
                ))}
            </div>
            <div className="draw__scale">
                <span>299 pieces</span>
                <span>= 14:57</span>
            </div>
        </div>
    )
}

function CopiesDrawing() {
    return (
        <div className="draw draw--copies" aria-hidden="true">
            {[0, 1, 2].map((i) => (
                <div key={i} className="draw__lane draw__lane--copy" />
            ))}
            <div className="draw__scale">
                <span>3 uploads</span>
                <span>1 row</span>
            </div>
        </div>
    )
}

export default function Home() {
    return (
        <main>
            <Suspense fallback={<HeroFallback />}>
                <Finder intro={<Intro />} />
            </Suspense>

            <section id="how" className="how wrap" aria-labelledby="how-title">
                <h2 id="how-title" className="section-title">
                    How it works
                </h2>
                <ol className="how__grid">
                    <li>
                        <SplitDrawing />
                        <h3>&ldquo;FULL&rdquo; often isn&rsquo;t</h3>
                        <p>
                            A 45-minute drama gets cut into three 15-minute pieces, and each piece is uploaded with
                            &ldquo;FULL&rdquo; in the title. You only find out when it stops.
                        </p>
                    </li>
                    <li>
                        <PiecesDrawing />
                        <h3>It checks the real length</h3>
                        <p>
                            FullCut reads how long your video is, strips words like FULL, Eng Sub and HD from the title, and
                            searches for every upload of that title.
                        </p>
                    </li>
                    <li>
                        <CopiesDrawing />
                        <h3>Same length, same file</h3>
                        <p>
                            Uploads within a few seconds of each other are copies of one file, so they share a row. A longer
                            upload under a renamed but close title gets flagged, so you can check it&rsquo;s the same show.
                        </p>
                    </li>
                </ol>
            </section>

            <section id="get" className="get wrap" aria-labelledby="get-title">
                <header className="get__head">
                    <h2 id="get-title" className="section-title">
                        Get FullCut
                    </h2>
                    <p>This site only finds. To download the longest version, use FullCut on your own computer.</p>
                </header>
                <div className="get__grid">
                    <article className="card card--desktop">
                        <div className="card__text">
                            <h3>Desktop app</h3>
                            <p className="card__for">Mac, Windows and Linux</p>
                            <p>Paste a link, see every length, and download the longest in one click.</p>
                            <a className="btn btn--primary" href={SITE.releases}>
                                <DownloadIcon />
                                Download the app
                            </a>
                        </div>
                        <picture className="card__shot">
                            <source srcSet={desktopDark.src} media="(prefers-color-scheme: dark)" />
                            <Image src={desktopLight} alt="The FullCut app showing a 45:09 version of a 14:57 upload" sizes="(max-width: 760px) 100vw, 640px" loading="eager" />
                        </picture>
                    </article>
                    <article className="card card--cli">
                        <h3>Command line</h3>
                        <p className="card__for">Needs Node.js 20 or newer</p>
                        <div className="cmd">
                            <code>
                                <span className="cmd__prompt">$</span> npx fullcut &lt;link&gt;
                            </code>
                            <CopyButton text="npx fullcut " className="cmd__copy" />
                        </div>
                        <div className="cmd">
                            <code>
                                <span className="cmd__prompt">$</span> npm i -g fullcut
                            </code>
                            <CopyButton text="npm i -g fullcut" className="cmd__copy" />
                        </div>
                    </article>
                    <article className="card card--ext">
                        <div className="card__text">
                            <h3>Browser extension</h3>
                            <p className="card__for">Chrome, Edge, Brave and Firefox</p>
                            <p>A note under the video when a longer version exists. For now, get it from the releases page.</p>
                            <a className="btn btn--ghost" href={SITE.releases}>
                                Get the extension
                            </a>
                        </div>
                        <div className="card__popup">
                            <Image src={extension} alt="The FullCut extension popup: there's a longer version, 45:09" sizes="200px" loading="eager" />
                        </div>
                    </article>
                </div>
            </section>
        </main>
    )
}
