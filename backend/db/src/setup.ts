import { readdir, readFile } from "node:fs/promises";
import type { Database } from "./client";

const sqlDir = new URL("../sql/", import.meta.url);

// Any fixed number: whoever applies the schema at the same time waits for the same lock.
const SCHEMA_LOCK = 7_246_001;

/** Applies every sql/NNNN_*.sql file in name order. Each file is idempotent, so this is safe on every start. */
export async function applySchema(database: Database): Promise<void> {
  const files = (await readdir(sqlDir)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  for (const file of files) {
    const statements = await readFile(new URL(file, sqlDir), "utf8");
    // Postgres runs a multi-statement query as one transaction, so the lock lasts for the whole file.
    await database.exec(database.driver === "postgres" ? `SELECT pg_advisory_xact_lock(${SCHEMA_LOCK});\n${statements}` : statements);
  }
}

/**
 * Applies the schema unless the database is hosted. Everyone shares the hosted one, so starting the API
 * or an import from an unfinished branch must not change it. Deploys do that, with `db:setup --hosted`.
 */
export async function applyLocalSchema(database: Database): Promise<void> {
  if (!database.hosted) await applySchema(database);
}
