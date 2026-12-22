import { fileURLToPath } from "node:url"
import { defineConfig } from "electron-vite"
import react from "@vitejs/plugin-react"

/** The FullCut engine is used straight from its source and bundled in, never edited here. */
const core = (p: string) => fileURLToPath(new URL(`../../packages/core/src/${p}`, import.meta.url))
const alias = [
    { find: /^@core\/node$/, replacement: core("node/index.ts") },
    { find: /^@core$/, replacement: core("index.ts") },
]

export default defineConfig({
    main: {
        resolve: { alias },
    },
    preload: {
        resolve: { alias },
    },
    renderer: {
        resolve: { alias },
        plugins: [react()],
        build: { minify: true },
    },
})
