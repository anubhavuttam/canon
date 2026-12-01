import { rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { loadRootEnv } from "../client";

// Deletes the local embedded database (PGlite) so the next `pnpm db:seed` starts clean.
// Refuses to touch a real Postgres server: drop that one yourself if you mean it.
loadRootEnv();
if (process.env.DATABASE_URL) {
  console.error("DATABASE_URL is set: db:reset only deletes the local embedded database. Nothing was changed.");
  process.exit(1);
}
const dir = process.env.PGLITE_DIR ?? fileURLToPath(new URL("../../../../.data/pglite", import.meta.url));
await rm(dir, { recursive: true, force: true });
console.log(`Deleted ${dir}. Run \`pnpm db:seed\` to recreate it.`);
