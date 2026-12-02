import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { applyLocalSchema, applySchema, connectionConfig, isLocalDatabaseUrl, openDatabase, outboxEvents, processOutbox, users, type Database } from "./index";

// What keeps the shared hosted database safe, against in-memory Postgres.

let database: Database;
beforeAll(async () => {
  database = await openDatabase({ inMemory: true });
  await applySchema(database);
});
afterAll(() => database.close());

describe("hosted database settings", () => {
  const hosted = "postgres://u:p%40ss@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=disable&application_name=canon";

  it("treats only this computer as local, and anything unreadable as hosted", () => {
    expect(isLocalDatabaseUrl("postgres://canon:canon@localhost:5432/canon")).toBe(true);
    expect(isLocalDatabaseUrl("postgres://canon:canon@127.0.0.1/canon")).toBe(true);
    expect(isLocalDatabaseUrl(hosted)).toBe(false);
    expect(isLocalDatabaseUrl("postgres://u:p@localhost.evil.example/canon")).toBe(false);
    expect(isLocalDatabaseUrl("not a url")).toBe(false);
  });

  it("always uses TLS for a hosted database, and checks the server when given its certificate", () => {
    expect(connectionConfig("postgres://canon:canon@localhost:5432/canon", undefined)).not.toHaveProperty("ssl");
    const plain = connectionConfig(hosted, undefined);
    expect(plain.ssl).toEqual({ rejectUnauthorized: false });
    expect(plain.connectionString).not.toContain("sslmode");
    expect(plain.connectionString).toContain("p%40ss");
    expect(plain.connectionString).toContain("application_name=canon");
    const pem = "-----BEGIN CERTIFICATE-----\\nabc\\n-----END CERTIFICATE-----";
    expect(connectionConfig(hosted, pem).ssl).toEqual({ ca: pem.replaceAll("\\n", "\n"), rejectUnauthorized: true });
  });

  it("never shows the password when the URL can't be read", () => {
    const bad = "postgres://u:hunter2/#@db.example:5432/postgres";
    expect(() => connectionConfig(bad, undefined)).toThrow(/percent-encoded/);
    expect(() => connectionConfig(bad, undefined)).not.toThrow(/hunter2/);
  });

  it("doesn't change a hosted schema on start", async () => {
    const ran: string[] = [];
    const fake = { ...database, exec: async (s: string) => void ran.push(s) };
    await applyLocalSchema({ ...fake, hosted: true });
    expect(ran).toEqual([]);
    await applyLocalSchema({ ...fake, hosted: false });
    expect(ran.length).toBeGreaterThan(0);
  });
});

it("leaves event types it doesn't know for the version that wrote them", async () => {
  const [row] = await database.db.insert(outboxEvents).values({ type: "future.event", payload: {} }).returning();
  expect(await processOutbox(database.db)).toBe(0);
  const [after] = await database.db.select().from(outboxEvents).where(eq(outboxEvents.id, row!.id));
  expect(after!.processedAt).toBeNull();
});

it("hides every table from Supabase's public API roles, but not from the API's own", async () => {
  const unlocked = async () =>
    (
      await database.db.execute<{ n: number }>(
        sql`SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace
            WHERE s.nspname IN ('public', 'staging') AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity`,
      )
    ).rows[0]!.n;
  // No "anon" role: an ordinary Postgres is left alone.
  expect(await unlocked()).toBeGreaterThan(0);

  await database.db.insert(users).values({ username: "secret" });
  await database.exec("CREATE ROLE anon; GRANT USAGE ON SCHEMA public TO anon; GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon");
  await applySchema(database);
  expect(await unlocked()).toBe(0);

  const count = async () => (await database.db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM users`)).rows[0]!.n;
  expect(await count()).toBe(1);
  await database.exec("SET ROLE anon");
  expect(await count()).toBe(0);
  await database.exec("RESET ROLE");
});
