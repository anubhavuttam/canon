import { build } from "esbuild";

// Bundles the API into bundle/server.mjs for Vercel (vercel.json): workspace packages and npm packages
// alike, so the function needs no node_modules at run time. Vercel Services (beta) bundles the entry
// again and loads anything left outside through backend/api/node_modules, but its file tracing doesn't
// copy pnpm's links for those packages, so the API crashed with "Cannot find module '@fastify/cors'".
// Don't call the folder dist, build or output: Vercel would move its files to the top of the function.
await build({
  absWorkingDir: import.meta.dirname,
  entryPoints: ["src/server.ts"],
  outfile: "bundle/server.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  sourcemap: true,
  external: [
    // Only loaded without DATABASE_URL, which never happens on Vercel. drizzle-orm/pglite stays outside
    // too: bundled, its import of PGlite would become a top-level import that runs on every start.
    "@electric-sql/pglite",
    "drizzle-orm/pglite",
    // Only loaded in development (app.ts); it needs static files the bundle doesn't carry.
    "@fastify/swagger-ui",
    // node-postgres tries this optional native driver and falls back to plain JavaScript.
    "pg-native",
  ],
  // CommonJS packages inside an ES module bundle still call require() for Node's own modules.
  banner: { js: 'import { createRequire as __canonCreateRequire } from "node:module"; const require = __canonCreateRequire(import.meta.url);' },
});
