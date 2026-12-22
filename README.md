<p align="center"><img src="brand/logo.svg" width="96" alt="FullCut"></p>

<h1 align="center">FullCut</h1>
<p align="center">Find the full version of a video, not the 15-minute part labelled "FULL". Then download it, from almost any site.</p>

Short dramas get re-uploaded again and again, and a lot of the "FULL" ones are really one part. FullCut reads a link, checks the real length, searches for every other upload, groups re-uploads by length, and shows you the longest one, plus longer uploads under a close title that are often the same show renamed.

## Get it

| | |
|---|---|
| **Website** | [fullcut.nedjoh.com](https://fullcut.nedjoh.com): paste a link, see the longest version |
| **Desktop** (Mac, Windows, Linux) | [Download from Releases](https://github.com/princenedjoh/fullcut/releases/latest) |
| **Command line** | `npx fullcut <link>`, see [apps/cli](apps/cli) |
| **Browser extension** (Chrome, Edge, Brave, Firefox) | [apps/extension](apps/extension) |
| **API** | `GET https://fullcut.nedjoh.com/api/find?q=<link or title>` |

## What's in here

| Folder | |
|---|---|
| `packages/core` | The engine: title cleaning and matching, site search, grouping by length, real-length check, downloading through yt-dlp |
| `apps/cli` | `fullcut` on npm |
| `apps/desktop` | Electron app for Mac, Windows and Linux |
| `apps/extension` | Browser extension: badge and in-page note when a longer version exists |
| `apps/web` | The website and public API (finds only; it never downloads or serves video) |
| `brand` | Logo, colours, type |

Downloads go through [yt-dlp](https://github.com/yt-dlp/yt-dlp), which supports over a thousand sites. Only download what you have the right to.

MIT licence.
