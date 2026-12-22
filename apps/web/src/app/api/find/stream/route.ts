import { InputError, cached, clientIp, overLimit, readQuery, runFind } from "@/lib/find"

/**
 * GET /api/find/stream?q=...
 * The same search as /api/find, sent as one JSON object per line so the page can show progress:
 *   {"type":"original","video":{...}}       the link was read
 *   {"type":"searching","done":3,"total":4} searches coming back
 *   {"type":"result","result":{...}}        the FindResult
 *   {"type":"error","message":"..."}
 */
export async function GET(request: Request) {
    const raw = new URL(request.url).searchParams.get("q")
    let q: string
    try {
        q = readQuery(raw)
    } catch (err) {
        const message = err instanceof InputError ? err.message : "Something went wrong."
        return line({ type: "error", message }, 400)
    }
    if (!cached(q)) {
        const wait = overLimit(clientIp(request))
        if (wait) return line({ type: "error", message: `Too many searches. Try again in ${wait} seconds.` }, 429)
    }

    const encoder = new TextEncoder()
    const stream = new ReadableStream({
        async start(controller) {
            const send = (obj: unknown) => {
                try {
                    controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"))
                } catch {
                    // The reader went away.
                }
            }
            try {
                const result = await runFind(q, { signal: request.signal, onProgress: send })
                send({ type: "result", result })
            } catch (err) {
                if (!request.signal.aborted) {
                    if (!(err instanceof InputError)) console.error("find failed", err)
                    send({ type: "error", message: err instanceof InputError ? err.message : "Something went wrong. Try again." })
                }
            } finally {
                try {
                    controller.close()
                } catch {}
            }
        },
    })
    return new Response(stream, {
        headers: {
            "content-type": "application/x-ndjson; charset=utf-8",
            "cache-control": "no-store",
            "x-accel-buffering": "no",
        },
    })
}

function line(obj: unknown, status: number) {
    return new Response(JSON.stringify(obj) + "\n", {
        status,
        headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
    })
}
