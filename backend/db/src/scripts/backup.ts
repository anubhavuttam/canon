import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isLocalDatabaseUrl, loadRootEnv, parseDatabaseUrl } from "../client";

// `pnpm db:backup`: saves the DATABASE_URL database to .data/backups/ with pg_dump (read-only).
// Needs PostgreSQL's command-line tools, at least as new as the server. Restore with pg_restore.
// The file holds emails and password hashes: keep it private. .data/ is git-ignored. Don't upload it
// as a GitHub Actions artifact either, because anyone can download those from a public repo.
loadRootEnv();
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL isn't set. To back up the embedded database, stop `pnpm dev` and copy .data/pglite.");
  process.exit(1);
}

/** PG_DUMP, else the newest one the Windows installer put in Program Files, else the one on PATH. */
function findPgDump(): string {
  if (process.env.PG_DUMP) return process.env.PG_DUMP;
  const root = "C:/Program Files/PostgreSQL";
  const versions = existsSync(root) ? readdirSync(root).sort((a, b) => Number(b) - Number(a)) : [];
  return versions.map((v) => `${root}/${v}/bin/pg_dump.exe`).find((path) => existsSync(path)) ?? "pg_dump";
}

const { hostname, port, username, password, pathname } = parseDatabaseUrl(url);
const dir = fileURLToPath(new URL("../../../../.data/backups/", import.meta.url));
mkdirSync(dir, { recursive: true });
const file = `${dir}canon-${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}.dump`;

// Connection details go in the environment, so the password never shows in the process list.
const result = spawnSync(
  findPgDump(),
  ["--format=custom", "--no-owner", "--no-privileges", "--schema=public", "--schema=staging", `--file=${file}`],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      PGHOST: hostname.replace(/^\[|\]$/g, ""),
      PGPORT: port || "5432",
      PGUSER: decodeURIComponent(username),
      PGPASSWORD: decodeURIComponent(password),
      PGDATABASE: decodeURIComponent(pathname.slice(1)) || "postgres",
      PGSSLMODE: isLocalDatabaseUrl(url) ? "prefer" : "require",
    },
  },
);
if (result.error || result.status !== 0) {
  rmSync(file, { force: true });
  console.error(result.error ? `Could not run pg_dump: ${result.error.message}. Install PostgreSQL's tools or set PG_DUMP.` : "Backup failed.");
  process.exit(1);
}
console.log(`Saved ${file}`);
