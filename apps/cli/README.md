# fullcut

Find the **full version** of a video, not the 15-minute part labelled "FULL". Then download it, from almost any site.

```sh
npx fullcut https://www.dailymotion.com/video/xc6ro92
```

```
  Betrayed by Three Wolves, Claimed by an SSS-Rank Serpent
  dailymotion · NectarScreenGrove · 14:57

  ✓ There's a longer version: 45:09 (3× longer)
  ! Also a 1:34:28 upload under a close title: Ditched By Wolves Claimed By The Serpent
    It may be the same show renamed. Check the first minute.

       LENGTH    COPIES  TITLE
    1  1:34:28   9×      Ditched By Wolves Claimed By The Serpent similar title
    3  45:09     18×     Betrayed by Three Wolves, Claimed by an SSS-Rank Serpent | Full S…
    8  14:57     18×     Betrayed by Three Wolves, Claimed by an SSS-Rank Serpent (yours)

  Download #3? [Enter = yes, a number = that one, n = no]
```

## Install

```sh
npm i -g fullcut     # or run it once with npx fullcut
```

Needs Node 20 or newer. The downloader it uses, [yt-dlp](https://github.com/yt-dlp/yt-dlp), is fetched on first use into `~/.fullcut/bin`, so there's nothing else to install. If you have `ffmpeg`, it's used to join the best video and sound and to save MP3s.

## Commands

| Command | What it does |
|---|---|
| `fullcut <link or title>` | Finds every upload of it, longest first, and offers to download the longest |
| `fullcut get <link>` | Downloads that video |
| `fullcut get <link> --full` | Finds the longest version and downloads that instead |
| `fullcut length <link>` | Checks the real length by adding up the video's own pieces, not the number on the page |
| `fullcut setup` | Installs or updates yt-dlp (sites change often; run this if a download breaks) |

Options: `-o <folder>` where to save, `-a` sound only (MP3), `-q 720` highest quality, `-y` don't ask, `--json` for scripts.

## How it works

Re-uploads pile noise onto the real name ("- FULL ✅", "| Full Short Drama (Eng Sub)", "HD", "2026"). FullCut strips that, searches Dailymotion and YouTube with the clean title (once normally, once asking only for videos longer than yours), then groups uploads by length: uploads within a few seconds of each other are copies of one file. The longest group with the same title is the answer. Longer uploads under a close but different title are shown separately: they're often the same drama renamed.

## Settings

| Variable | |
|---|---|
| `FULLCUT_HOME` | Where FullCut keeps yt-dlp (default `~/.fullcut`) |
| `FULLCUT_YTDLP` | Use this yt-dlp instead |
| `NO_COLOR` | Plain output |

Only download what you have the right to. MIT licence.
