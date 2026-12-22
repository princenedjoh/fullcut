# FullCut for Mac, Windows and Linux

Paste a video link. FullCut shows its real length, finds the longest upload of the same thing, and downloads it.

Built with Electron, React and TypeScript. The finding and downloading come from [`packages/core`](../../packages/core), bundled in from source.

## Run it

```sh
cd apps/desktop
npm install
npm run dev        # opens the app with live reload
```

On first launch FullCut downloads its own copy of yt-dlp (the free helper that reads and saves videos) into `~/.fullcut/bin`, with a progress screen. If yt-dlp is already installed and on your `PATH`, it uses that instead. ffmpeg comes bundled.

## Build it

```sh
npm run build      # type-check and bundle into out/
npm run dist       # installers for this computer, in release/
npm run dist:mac   # .dmg + .zip for Apple silicon and Intel
npm run dist:win   # NSIS installer
npm run dist:linux # AppImage + .deb
```

Pushing a `v*` tag runs [`.github/workflows/desktop.yml`](../../.github/workflows/desktop.yml), which builds on all three systems and attaches the files to the GitHub Release.

Builds are unsigned for now. The places to add signing are marked `SIGNING` in `electron-builder.yml` and in the workflow. Until then, macOS users open it the first time with right-click → Open, and Windows shows a SmartScreen prompt.

## Links from the browser extension

The app answers two kinds of links:

- `fullcut://download?url=<encoded video link>` starts downloading it.
- `fullcut://find?url=<encoded video link>` opens it in the finder.

They work whether FullCut is closed or already open (only one copy ever runs). The installed app registers itself; `npm run dev` leaves the system's choice alone.

## Where things are

| Path | What |
|---|---|
| `src/main/` | The app itself: window, `fullcut://` links, downloads, settings |
| `src/preload/` | The only bridge to the window (`window.fullcut`, typed in `src/shared/api.ts`) |
| `src/renderer/` | The interface |
| `scripts/make-icons.mjs` | Makes every icon size from `brand/logo.svg` (`npm run icons`) |
| `scripts/ffmpeg-*.cjs` | Puts the right ffmpeg in each package (Intel vs Apple silicon) |

Settings and the downloads list live in the app's data folder. Downloads go to `~/Downloads/FullCut` unless you pick another folder.

## Safety

The window has no Node access (`contextIsolation` on, `nodeIntegration` off, sandboxed) and can only call the functions in `window.fullcut`. Only `http(s)` links are passed to yt-dlp or the browser. A strict Content Security Policy blocks remote scripts.
