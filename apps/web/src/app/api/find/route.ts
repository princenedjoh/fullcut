import { CDN_CACHE_HEADER, InputError, cached, clientIp, overLimit, readQuery, runFind } from "@/lib/find"

/**
 * GET /api/find?q=<link or title>
 * Returns FullCut's FindResult as JSON. See /api for the docs.
 */
export async function GET(request: Request) {
    // Read the request outside the try: during the build Next.js stops here on purpose, and that must not be caught.
    const raw = new URL(request.url).searchParams.get("q")
    const headers = { "access-control-allow-origin": "*" }
    try {
        const q = readQuery(raw)
        if (!cached(q)) {
            const wait = overLimit(clientIp(request))
            if (wait) {
                return Response.json(
                    { error: `Too many searches. Try again in ${wait} seconds.` },
                    { status: 429, headers: { ...headers, "retry-after": String(wait) } },
                )
            }
        }
        const result = await runFind(q, { signal: request.signal })
        return Response.json(result, { headers: { ...headers, "cache-control": CDN_CACHE_HEADER } })
    } catch (err) {
        if (err instanceof InputError) return Response.json({ error: err.message }, { status: err.status, headers })
        console.error("find failed", err)
        return Response.json({ error: "Something went wrong. Try again." }, { status: 500, headers })
    }
}
