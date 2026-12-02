import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";

export type Db = PgliteDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export interface Database {
  db: Db;
  driver: "pglite" | "postgres";
  /** True for a Postgres on another machine (Supabase…): the team's shared, live data. */
  hosted: boolean;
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

/** True when the URL points at this computer. Anything else, or a URL that can't be read, counts as hosted. */
export function isLocalDatabaseUrl(url: string): boolean {
  try {
    return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** Parses DATABASE_URL. Node's own "Invalid URL" error prints the whole string, password included. */
export function parseDatabaseUrl(url: string): URL {
  try {
    return new URL(url);
  } catch {
    throw new Error("DATABASE_URL isn't a valid URL. Special characters in the password must be percent-encoded (@ is %40, # is %23).");
  }
}

/**
 * Connection settings for node-postgres. Hosted databases always use TLS, whatever `sslmode` the URL
 * has (node-postgres would let it override `ssl`). With DATABASE_CA_CERT (the provider's CA certificate,
 * as PEM text or a file path) the server's identity is checked too; without it, traffic is only encrypted.
 */
export function connectionConfig(url: string, caCert = process.env.DATABASE_CA_CERT) {
  if (isLocalDatabaseUrl(url)) return { connectionString: url };
  const parsed = parseDatabaseUrl(url);
  for (const key of ["ssl", "sslmode", "sslrootcert", "sslcert", "sslkey", "uselibpqcompat"]) parsed.searchParams.delete(key);
  // Hosting dashboards often store line breaks as a literal \n.
  const ca = caCert && (caCert.includes("BEGIN CERTIFICATE") ? caCert.replaceAll("\\n", "\n") : readFileSync(caCert, "utf8"));
  return { connectionString: parsed.toString(), ssl: ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false } };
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
    const pool = new pg.Pool({ ...connectionConfig(url), max: Number(process.env.DB_POOL_MAX ?? 10) });
    // Hosted databases and their poolers close idle connections. The pool replaces them by itself, but
    // without a listener the "error" event would stop the whole process.
    pool.on("error", (err) => console.error("database: idle connection closed:", err.message));
    // Same query builder API; typed as one Db so callers don't care which driver runs.
    const db = drizzle(pool, { schema }) as unknown as Db;
    return {
      db,
      driver: "postgres",
      hosted: !isLocalDatabaseUrl(url),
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
    hosted: false,
    exec: async (sql) => {
      await client.exec(sql);
    },
    close: () => client.close(),
  };
}
