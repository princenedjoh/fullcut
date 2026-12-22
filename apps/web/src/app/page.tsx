import { Suspense } from "react"
import { CopyButton } from "@/components/CopyButton"
import { Finder } from "@/components/Finder"
import { SITE } from "@/lib/site"

function FinderFallback() {
    // Same shape as the real form, shown until the page reads the address bar.
    return (
        <form className="search" aria-hidden="true">
            <input placeholder="Paste a video link or type a title" disabled />
            <button type="button" className="btn btn--primary search__go" disabled>
                Find it
            </button>
        </form>
    )
}

export default function Home() {
    return (
        <main>
            <section className="hero wrap">
                <h1>
                    Find the whole video,
                    <br /> not just part one.
                </h1>
                <p className="hero__sub">
                    Short dramas get uploaded as &ldquo;FULL&rdquo; when they&rsquo;re really one 15-minute part. Paste the link
                    and FullCut finds the longest upload of the same thing.
                </p>
                <Suspense fallback={<FinderFallback />}>
                    <Finder />
                </Suspense>
            </section>

            <section id="how" className="how wrap" aria-labelledby="how-title">
                <h2 id="how-title" className="section-title">
                    How it works
                </h2>
                <ol className="how__grid">
                    <li>
                        <div className="mini" aria-hidden="true">
                            <span className="mini__seg">14:57</span>
                            <span className="mini__seg">14:57</span>
                            <span className="mini__seg">15:15</span>
                        </div>
                        <h3>&ldquo;FULL&rdquo; often isn&rsquo;t</h3>
                        <p>
                            A 45-minute drama gets cut into three 15-minute pieces, and each piece is uploaded with
                            &ldquo;FULL&rdquo; in the title. You only find out when it stops.
                        </p>
                    </li>
                    <li>
                        <div className="mini" aria-hidden="true">
                            <span className="mini__whole">45:09</span>
                        </div>
                        <h3>It checks the real length</h3>
                        <p>
                            FullCut reads how long your video is, strips words like FULL, Eng Sub and HD from the title, and
                            searches for every upload of that title.
                        </p>
                    </li>
                    <li>
                        <div className="mini mini--stack" aria-hidden="true">
                            <span className="mini__copy" />
                            <span className="mini__copy" />
                            <span className="mini__copy" />
                        </div>
                        <h3>Same length, same file</h3>
                        <p>
                            Uploads within a few seconds of each other are copies of one file, so they share a row. A longer
                            upload under a renamed but close title gets flagged, so you can check it&rsquo;s the same show.
                        </p>
                    </li>
                </ol>
            </section>

            <section id="get" className="get wrap" aria-labelledby="get-title">
                <h2 id="get-title" className="section-title">
                    Get FullCut
                </h2>
                <p className="get__lead">
                    This site only finds. To download the longest version, use FullCut on your own computer.
                </p>
                <div className="get__grid">
                    <article className="card">
                        <h3>Desktop app</h3>
                        <p className="card__for">Mac, Windows and Linux</p>
                        <p>Paste a link, see every length, and download the longest in one click.</p>
                        <a className="btn btn--primary" href={SITE.releases}>
                            Download the app
                        </a>
                    </article>
                    <article className="card">
                        <h3>Command line</h3>
                        <p className="card__for">Needs Node.js</p>
                        <div className="cmd">
                            <code>npx fullcut &lt;link&gt;</code>
                            <CopyButton text="npx fullcut " className="cmd__copy" />
                        </div>
                        <div className="cmd">
                            <code>npm i -g fullcut</code>
                            <CopyButton text="npm i -g fullcut" className="cmd__copy" />
                        </div>
                    </article>
                    <article className="card">
                        <h3>Browser extension</h3>
                        <p className="card__for">Chrome, Edge, Brave and Firefox</p>
                        <p>FullCut right on the video page, no copying links. For now, get it from the releases page.</p>
                        <a className="btn btn--ghost" href={SITE.releases}>
                            Get the extension
                        </a>
                    </article>
                </div>
            </section>
        </main>
    )
}
