// Deletes the end-to-end tests' embedded database, so every run starts from a fresh seed.
// Refuses any other folder: PGLITE_DIR could point at someone's real local database.
import { rmSync } from "node:fs";
import path from "node:path";

const dir = process.env.PGLITE_DIR;
if (!dir || path.basename(dir) !== "pglite-e2e") {
  console.error(`reset-db: PGLITE_DIR must end in pglite-e2e (got ${dir ?? "nothing"}). Nothing was deleted.`);
  process.exit(1);
}
rmSync(dir, { recursive: true, force: true });
