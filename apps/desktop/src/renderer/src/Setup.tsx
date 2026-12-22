import type { SetupState } from "../../shared/api"
import { formatBytes } from "./format"
import { Logo } from "./icons"

/** First run: FullCut fetches its download helper (yt-dlp) once, with visible progress. */
export function Setup({ state }: { state: SetupState }) {
    const installing = state.status === "installing"
    const pct = installing && state.total ? Math.min(100, (state.received / state.total) * 100) : null

    return (
        <div className="setup" data-status={state.status} role="dialog" aria-modal="true" aria-labelledby="setup-title">
            <div className="setup-card">
                <Logo size={72} />
                {state.status === "error" ? (
                    <>
                        <h1 id="setup-title">FullCut couldn't finish getting ready</h1>
                        <p className="setup-text">It needs to download a small free helper once, to read and save videos. Check your internet, then try again.</p>
                        <p className="setup-why">{state.message}</p>
                        <button className="btn btn-primary" onClick={() => window.fullcut.setup.retry()}>
                            Try again
                        </button>
                    </>
                ) : (
                    <>
                        <h1 id="setup-title">Getting FullCut ready</h1>
                        <p className="setup-text">
                            {installing
                                ? "Downloading the free helper that reads and saves videos. This happens once."
                                : "Checking everything's in place…"}
                        </p>
                        <div className="setup-progress" aria-hidden={!installing}>
                            <div className="bar">
                                <div className={`bar-fill${pct == null ? " bar-indeterminate" : ""}`} style={pct == null ? undefined : { transform: `scaleX(${pct / 100})` }} />
                            </div>
                            <div className="setup-numbers">
                                {installing ? (state.total ? `${formatBytes(state.received)} of ${formatBytes(state.total)}` : formatBytes(state.received) || "Starting…") : " "}
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    )
}
