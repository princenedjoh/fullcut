import { defineConfig } from "tsup"
import { readFileSync } from "node:fs"

const { version } = JSON.parse(readFileSync("./package.json", "utf8"))

export default defineConfig({
    entry: { cli: "src/cli.ts" },
    format: ["esm"],
    target: "node20",
    platform: "node",
    clean: true,
    // The engine is bundled in, so the published package has no dependencies.
    noExternal: [/^@fullcut\//],
    banner: { js: "#!/usr/bin/env node" },
    define: { __VERSION__: JSON.stringify(version) },
})
