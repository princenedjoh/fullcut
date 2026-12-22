# FullCut for your browser

Shows when a video has a longer upload. Short dramas often get re-uploaded as "FULL" when they're really one 15-minute part; FullCut finds the longest upload of the same thing.

Works in Chrome, Edge, Brave (and other Chromium browsers) and Firefox.

- **Toolbar badge** on Dailymotion videos and YouTube watch pages: `3×` or `+23m` when a longer version exists.
- **Popup**: this video's length, a clear answer ("There's a longer version: 45:09, 3× longer" or "This looks like the whole thing"), then every version longest first, with Open, Download and Copy link. The search box looks up any title or link.
- **Chip on Dailymotion pages**, under the title: "Longer version: 45:09 →". Click it to go there, or × to hide it.
- **Download** opens the FullCut desktop app (`fullcut://download?url=…`). No app? The popup links to it and gives the command-line way: `npx fullcut get "<link>"`.

A check runs several searches and takes about 5–20 seconds. Results are kept for 12 hours, so going back to a video is instant.

## Install from source

```sh
cd apps/extension
npm install
npm run build
```

- **Chrome / Edge / Brave**: open `chrome://extensions` (`edge://extensions`, `brave://extensions`), turn on Developer mode, click **Load unpacked**, pick `apps/extension/dist/chrome`.
- **Firefox**: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…**, pick `apps/extension/dist/firefox/manifest.json`. If Firefox asks, allow access to the sites below (Extensions → FullCut → Permissions), or the badge and chip won't show.

## Build

| Command | What it does |
|---|---|
| `npm run build` | Builds `dist/chrome/` and `dist/firefox/`, plus `dist/fullcut-chrome-<version>.zip` (Chrome Web Store, Edge Add-ons) and `dist/fullcut-firefox-<version>.zip` (Firefox Add-ons). |
| `npm run dev` | Rebuilds on every change. Reload the extension in the browser afterwards. |
| `npm run typecheck` | Type checks. |
| `npm run verify` | Loads `dist/chrome` in a real Chromium, opens two test videos and checks the badge, popup and chip. Saves screenshots to `screenshots/`. |
| `npm run lint:firefox` | Runs Mozilla's add-on checker on `dist/firefox`. |

The engine is `packages/core`, bundled from source with esbuild. Output isn't minified, so store reviewers can read it as is. Icons are made from `brand/logo.svg` at build time.

Chrome gets a service worker; Firefox gets a background script and `browser_specific_settings` (add-on id, minimum version 140, data-collection declaration).

## Permissions, and why

| Permission | Why |
|---|---|
| `storage` | Keeps recent results for 12 hours so a video isn't checked twice. Stays on your computer. |
| `https://www.dailymotion.com/*` | Reads which video you're on, sets the badge, and shows the "Longer version" chip under the title. |
| `https://api.dailymotion.com/*` | Dailymotion's public API: reads a video's title and length, and searches for other uploads of it. This is where all the finding happens. |
| `https://www.youtube.com/*` | On YouTube watch pages, reads the video's title and length from the page so FullCut can look for longer uploads of it. Also reads titles of YouTube links you paste into the search box. |
| `https://vimeo.com/*` | Reads the title of a Vimeo link you paste into the search box (Vimeo's public oEmbed address). |

No other sites, no `tabs`, no "read all websites". Nothing is sent to FullCut or anyone else: the only requests go to the sites above. For the Firefox data-collection label, video titles are sent to Dailymotion's search (`websiteContent`).
