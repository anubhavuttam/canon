import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";

export type Db = PgliteDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export interface Database {
  db: Db;
  driver: "pglite" | "postgres";
  /** Run raw SQL that may contain several statements (used for setup). */
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));

/** Loads <repo>/.env if it exists (Node 20.12+). Real env vars win. */
export function loadRootEnv(): void {
  const file = `${repoRoot}.env`;
  if (existsSync(file)) process.loadEnvFile(file);
}

/**
 * DATABASE_URL set   → real Postgres via node-postgres (production, Docker).
 * DATABASE_URL unset → embedded Postgres (PGlite) in <repo>/.data/pglite. No install needed,
 *                      but only ONE process can open it at a time.
 */
export async function openDatabase(options: { inMemory?: boolean } = {}): Promise<Database> {
  loadRootEnv();
  const url = options.inMemory ? undefined : process.env.DATABASE_URL;

  if (url) {
    const { default: pg } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const pool = new pg.Pool({ connectionString: url, max: Number(process.env.DB_POOL_MAX ?? 10) });
    // Same query builder API; typed as one Db so callers don't care which driver runs.
    const db = drizzle(pool, { schema }) as unknown as Db;
    return {
      db,
      driver: "postgres",
      exec: async (sql) => {
        await pool.query(sql);
      },
      close: () => pool.end(),
    };
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { pg_trgm } = await import("@electric-sql/pglite/contrib/pg_trgm");
  const { drizzle } = await import("drizzle-orm/pglite");
  let client: InstanceType<typeof PGlite>;
  if (options.inMemory) {
    // Throwaway database for tests.
    client = new PGlite({ extensions: { pg_trgm } });
  } else {
    const dir = process.env.PGLITE_DIR ?? `${repoRoot}.data/pglite`;
    mkdirSync(dir, { recursive: true });
    client = new PGlite(dir, { extensions: { pg_trgm } });
  }
  await client.waitReady;
  const db = drizzle(client, { schema });
  return {
    db,
    driver: "pglite",
    exec: async (sql) => {
      await client.exec(sql);
    },
    close: () => client.close(),
  };
}
