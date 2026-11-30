import { readFile } from "node:fs/promises";
import type { Database } from "./client";

/** Applies sql/0000_init.sql. Idempotent, so it is safe on every start. */
export async function applySchema(database: Database): Promise<void> {
  const sql = await readFile(new URL("../sql/0000_init.sql", import.meta.url), "utf8");
  await database.exec(sql);
}
