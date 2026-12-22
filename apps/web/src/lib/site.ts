export const SITE = {
    url: "https://fullcut.nedjoh.com",
    description:
        "Short dramas get uploaded as “FULL” when they're one 15-minute part. Paste a link and FullCut shows how long it really is and finds the longest upload of the same thing.",
    repo: "https://github.com/princenedjoh/fullcut",
    releases: "https://github.com/princenedjoh/fullcut/releases/latest",
}

/** Example links for the "try one" buttons. */
export const EXAMPLES = [
    { label: "a 14:57 “FULL” drama", q: "https://www.dailymotion.com/video/xc6ro92" },
    { label: "a 1:34:06 “full movie”", q: "https://www.dailymotion.com/video/xc6lmn2" },
]

/** Opens the FullCut desktop app on this video. */
export const appDownloadLink = (url: string) => `fullcut://download?url=${encodeURIComponent(url)}`

/** The real result shown on the home page before you search. */
export const EXAMPLE = {
    q: "https://www.dailymotion.com/video/xc6ro92",
    title: "Betrayed by Three Wolves, Claimed by an SSS-Rank Serpent",
    yours: 897,
    whole: 2709,
}
