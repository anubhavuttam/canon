import { readFileSync } from "node:fs";
import { build } from "esbuild";

// Bundles the API into bundle/server.mjs for Vercel (vercel.json). Workspace packages (@canon/*) are
// TypeScript source that plain Node can't run, so they go into the bundle; npm packages stay outside.
// Don't call the folder dist, build or output: Vercel would move its files to the top of the function,
// away from backend/api/node_modules, and the API couldn't find its packages.
const { dependencies } = JSON.parse(readFileSync(new URL("package.json", import.meta.url), "utf8"));

await build({
  absWorkingDir: import.meta.dirname,
  entryPoints: ["src/server.ts"],
  outfile: "bundle/server.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  sourcemap: true,
  // PGlite is only loaded without DATABASE_URL, which never happens on Vercel.
  external: [...Object.keys(dependencies).filter((name) => !name.startsWith("@canon/")), "@electric-sql/pglite"],
});
