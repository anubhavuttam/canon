import { readdir, readFile } from "node:fs/promises";
import type { Database } from "./client";

const sqlDir = new URL("../sql/", import.meta.url);

/** Applies every sql/NNNN_*.sql file in name order. Each file is idempotent, so this is safe on every start. */
export async function applySchema(database: Database): Promise<void> {
  const files = (await readdir(sqlDir)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  for (const file of files) {
    await database.exec(await readFile(new URL(file, sqlDir), "utf8"));
  }
}
