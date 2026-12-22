import type { Metadata } from "next"
import { CACHE_SECONDS, MAX_INPUT } from "@/lib/find"
import { SITE } from "@/lib/site"

export const metadata: Metadata = {
    title: "API",
    description: "FullCut's free JSON API: send a video link or title, get every upload's length, longest first.",
    alternates: { canonical: "/api" },
}

const EXAMPLE = `curl "${SITE.url}/api/find?q=https://www.dailymotion.com/video/xc6ro92"

# or search by title
curl "${SITE.url}/api/find?q=my%20parents%20regretted%20it%20after%20i%20left"`

const RESPONSE = `{
  "verdict": "longer-found",
  "query": "betrayed by three wolves claimed by an sss rank serpent",
  "original": {
    "site": "dailymotion",
    "title": "Betrayed by Three Wolves, Claimed by an SSS-Rank Serpent",
    "duration": 897,
    ...
  },
  "longest": {
    "duration": 2709,
    "copies": 18,
    "match": "same-title",
    "url": "https://www.dailymotion.com/video/...",
    ...
  },
  "longestSimilar": { "duration": 5668, "match": "similar-title", ... },
  "candidates": [ ...one per length, longest first... ],
  "parts": [],
  "sources": [{ "site": "dailymotion", "ok": true }]
}`

export default function ApiDocs() {
    return (
        <main className="doc wrap">
            <h1>API</h1>
            <p>
                The same search the home page runs, as JSON. Free, no key needed. It only finds videos, it never downloads them.
            </p>

            <div className="endpoint">
                <b>GET</b>
                <span>/api/find?q=&lt;link or title&gt;</span>
            </div>
            <pre>
                <code>{EXAMPLE}</code>
            </pre>

            <h2>What you send</h2>
            <p>
                <code>q</code> is a video link (Dailymotion, YouTube or Vimeo) or a plain title. Keep it under {MAX_INPUT}{" "}
                characters. Encode it if it has <code>&amp;</code> or <code>#</code> in it.
            </p>

            <h2>What you get back</h2>
            <pre>
                <code>{RESPONSE}</code>
            </pre>
            <table className="fields">
                <tbody>
                    <tr>
                        <th>verdict</th>
                        <td>
                            <code>longer-found</code>: a longer upload of the same thing exists. <code>looks-complete</code>:
                            nothing meaningfully longer. <code>listed</code>: a title search, or a site that doesn&rsquo;t share
                            lengths, so here are the versions. <code>no-matches</code>: nothing matched.
                        </td>
                    </tr>
                    <tr>
                        <th>duration</th>
                        <td>Length in seconds, or null when the site doesn&rsquo;t say.</td>
                    </tr>
                    <tr>
                        <th>candidates</th>
                        <td>
                            One entry per length, longest first. <code>copies</code> is how many uploads have that length (within a
                            few seconds), <code>isOriginal</code> marks the one you sent.
                        </td>
                    </tr>
                    <tr>
                        <th>match</th>
                        <td>
                            <code>same-title</code>, or <code>similar-title</code> when most words match. Similar ones are often the
                            same drama renamed, but not always.
                        </td>
                    </tr>
                    <tr>
                        <th>longest</th>
                        <td>The longest upload with the same title.</td>
                    </tr>
                    <tr>
                        <th>longestSimilar</th>
                        <td>A longer upload under a close but different title, when there is one.</td>
                    </tr>
                    <tr>
                        <th>parts</th>
                        <td>Uploads that look like numbered parts (&ldquo;Part 2&rdquo;), in order.</td>
                    </tr>
                    <tr>
                        <th>sources</th>
                        <td>Which sites were searched and whether they answered.</td>
                    </tr>
                </tbody>
            </table>

            <h2>Errors</h2>
            <p>
                Errors come back as <code>{`{ "error": "..." }`}</code> in plain words: <strong>400</strong> for a missing or bad{" "}
                <code>q</code>, <strong>422</strong> when the video can&rsquo;t be read (private, deleted, or a site the website
                can&rsquo;t read), <strong>429</strong> when you&rsquo;re going too fast.
            </p>

            <h2>Fair use</h2>
            <ul>
                <li>
                    Results are kept for {CACHE_SECONDS / 3600} hours, so asking again for the same thing is instant and free.
                </li>
                <li>New searches are limited to about 12 a minute from one address. A search takes 5 to 20 seconds.</li>
                <li>Calls from web pages on other sites are allowed.</li>
            </ul>
        </main>
    )
}
