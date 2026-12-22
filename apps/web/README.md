# FullCut website

The finder at **https://fullcut.nedjoh.com**. Paste a video link (or type a title) and it shows how long the video really is and the longest upload of the same thing.

The site only finds. It never downloads or passes video files through the server. Downloading is done by the desktop app and the command-line tool on people's own computers ("Download in the app" opens `fullcut://download?url=…`).

## Run it

```sh
npm install
npm run dev     # http://localhost:3000
npm run build && npm start
```

Node 20 or newer.

## How it's put together

- Next.js App Router (Turbopack), TypeScript, plain CSS in `src/app/globals.css` (brand colours from `brand/README.md`, light and dark follow the system).
- The engine is `packages/core`, imported from source as `@fullcut/core` (see `tsconfig.json` and `next.config.ts`). `turbopack.root` is the repo root so files outside `apps/web` can be read, and `loaders/strip-js-ext.cjs` drops the `.js` from core's relative imports (`./finder.js` is `finder.ts` on disk).
- `GET /api/find?q=` is the public JSON API (docs at `/api`). `GET /api/find/stream?q=` is the same search sent one JSON line at a time, so the page can show progress.
- Results are kept for 6 hours: in memory on each server, and by the CDN (`s-maxage`) for `/api/find`. New searches are limited to 12 a minute per IP (in memory, per server). Input over 500 characters is refused.
- `src/app/opengraph-image.tsx` draws the share image with Inter from `assets/` (SIL Open Font License). `icon.svg` is `brand/logo.svg`.

## Deploy on Vercel

1. Import the repo in Vercel.
2. **Root Directory:** `apps/web`. Leave "Include files outside the root directory in the Build Step" on (the default), because the site reads `packages/core`.
3. Framework preset: Next.js. Build command and output: defaults. No environment variables needed.
4. Add the domain `fullcut.nedjoh.com`.

## Screenshots

`screenshots/` has the home page with a result at desktop (1440 wide) and phone (390 wide) sizes, light and dark, taken with Playwright against `npm start`.
