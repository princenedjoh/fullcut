import path from "node:path"
import type { NextConfig } from "next"

// The FullCut engine lives in ../../packages/core and is imported from source.
// Turbopack only reads files inside its root, so the root is the monorepo, not apps/web.
// Vercel clones the whole repo even with Root Directory set to apps/web, so this works there too.
const monorepoRoot = path.join(__dirname, "../..")

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: {
    root: monorepoRoot,
    rules: {
      "*.ts": {
        condition: { path: /packages\/core\/src\// },
        loaders: [path.join(__dirname, "loaders/strip-js-ext.cjs")],
        as: "*.ts",
      },
    },
    resolveAlias: {
      "@fullcut/core": "../../packages/core/src/index.ts",
    },
  },
  outputFileTracingRoot: monorepoRoot,
}

export default nextConfig
