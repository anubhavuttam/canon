import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { applySchema, openDatabase, users, works, type Database } from "@canon/db";
import { buildApp, type App } from "./app";

// How the API behaves behind Vercel and on a hosted database.

const WEB = "http://localhost:3000";
const secret = "test-secret-test-secret-test-secret-0123";
const CRON = "cron-secret";
let database: Database;
let app: App;
let userId: string;
let workId: string;

beforeAll(async () => {
  database = await openDatabase({ inMemory: true });
  await applySchema(database);
  app = await buildApp(database.db, { logger: false, cronSecret: CRON, auth: { baseURL: WEB, secret, google: null } });
  userId = (await database.db.insert(users).values({ username: "ana" }).returning())[0]!.id;
  workId = (await database.db.insert(works).values({ slug: "film", type: "movie", title: "Film", progressUnit: "none" }).returning())[0]!.id;
});
afterAll(async () => {
  await app.close();
  await database.close();
});

describe("hosting", () => {
  it("answers under /api as well, without touching Better Auth's /api/auth", async () => {
    expect((await app.inject("/health")).statusCode).toBe(200);
    expect((await app.inject("/api/health")).statusCode).toBe(200);
    expect((await app.inject("/api/franchises")).json()).toEqual([]);
    expect((await app.inject("/api/auth/ok")).json()).toEqual({ ok: true });
  });

  it("updates rating totals as part of the request, with no worker running", async () => {
    const totals = async () => {
      const [w] = await database.db.select().from(works).where(eq(works.id, workId));
      return [w!.ratingSum, w!.ratingCount].map(Number);
    };
    const url = `/me/entries/${workId}`;
    const headers = { "x-user-id": userId };
    const res = await app.inject({ method: "PUT", url, headers, payload: { status: "completed", rating: 80 } });
    expect(res.statusCode).toBe(200);
    expect(await totals()).toEqual([80, 1]);
    expect((await app.inject({ method: "DELETE", url, headers })).statusCode).toBe(204);
    expect(await totals()).toEqual([0, 0]);
  });

  it("only runs the catch-up job with the secret", async () => {
    const run = (authorization?: string) => app.inject({ url: "/api/cron/outbox", headers: authorization ? { authorization } : {} });
    expect((await run()).statusCode).toBe(401);
    expect((await run("Bearer wrong")).statusCode).toBe(401);
    expect((await run(`Bearer ${CRON}`)).json()).toEqual({ processed: 0, failing: 0 });
    const off = await buildApp(database.db, { logger: false, cronSecret: "", auth: { baseURL: WEB, secret } });
    expect((await off.inject({ url: "/cron/outbox", headers: { authorization: "Bearer " } })).statusCode).toBe(401);
    await off.close();
  });

  it("doesn't count the website's public data calls, and counts each visitor it names", async () => {
    const key = "internal-key";
    const limited = await buildApp(database.db, { logger: false, rateLimitMax: 1, internalKey: key, auth: { baseURL: WEB, secret } });
    // Every call comes from the same address, as on Vercel.
    const hit = async (headers: Record<string, string>) => (await limited.inject({ url: "/health", remoteAddress: "198.51.100.1", headers })).statusCode;
    const site = { "x-internal-key": key };
    expect([await hit(site), await hit(site), await hit(site)]).toEqual([200, 200, 200]);
    expect(await hit({ ...site, "x-visitor-ip": "203.0.113.1" })).toBe(200);
    expect(await hit({ ...site, "x-visitor-ip": "203.0.113.2" })).toBe(200);
    expect(await hit({ ...site, "x-visitor-ip": "203.0.113.1" })).toBe(429);
    // Without the right key, neither header helps anyone dodge the limit.
    expect(await hit({ "x-internal-key": "wrong" })).toBe(200);
    expect(await hit({ "x-internal-key": "wrong", "x-visitor-ip": "203.0.113.9" })).toBe(429);
    await limited.close();

    const noKey = await buildApp(database.db, { logger: false, rateLimitMax: 1, internalKey: "", auth: { baseURL: WEB, secret } });
    expect((await noKey.inject({ url: "/health", headers: { "x-internal-key": "" } })).statusCode).toBe(200);
    expect((await noKey.inject({ url: "/health", headers: { "x-internal-key": "" } })).statusCode).toBe(429);
    await noKey.close();
  });

  it("ignores the dev x-user-id header on a hosted database, even from localhost", async () => {
    const shared = await buildApp(database.db, { logger: false, allowDevHeader: false, auth: { baseURL: WEB, secret } });
    expect((await app.inject({ url: "/me", headers: { "x-user-id": userId } })).statusCode).toBe(200);
    expect((await shared.inject({ url: "/me", headers: { "x-user-id": userId } })).statusCode).toBe(401);
    await shared.close();
  });

  it("emails reset links through Resend, and never logs them on a hosted site", async () => {
    const site = "https://canon.example";
    const hosted = await buildApp(database.db, { logger: false, auth: { baseURL: site, secret, google: null } });
    const post = (path: string, payload: object) => hosted.inject({ method: "POST", url: `/api/auth${path}`, headers: { origin: site }, payload });
    const logged: string[] = [];
    const spies = (["info", "error", "log", "warn"] as const).map((m) => vi.spyOn(console, m).mockImplementation((...a) => void logged.push(a.join(" "))));
    const send = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("{}"));
    try {
      expect((await post("/sign-up/email", { email: "bo@example.com", name: "Bo", username: "bo_hosted", password: "correct horse battery" })).statusCode).toBe(200);
      const ask = () => post("/request-password-reset", { email: "bo@example.com", redirectTo: `${site}/reset-password` });
      vi.stubEnv("RESEND_API_KEY", "");
      expect((await ask()).statusCode).toBe(200);
      expect(send).not.toHaveBeenCalled();
      expect(logged.join("\n")).toContain("no email was sent");
      vi.stubEnv("RESEND_API_KEY", "re_test");
      vi.stubEnv("EMAIL_FROM", "canon <hello@canon.example>");
      expect((await ask()).statusCode).toBe(200);
      await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
      const body = JSON.parse(String(send.mock.calls[0]![1]!.body)) as { to: string[]; text: string };
      expect(body.to).toEqual(["bo@example.com"]);
      expect(body.text).toContain(`${site}/api/auth/reset-password/`);
      expect(logged.join("\n")).not.toContain("/reset-password/");
    } finally {
      vi.unstubAllEnvs();
      send.mockRestore();
      spies.forEach((s) => s.mockRestore());
      await hosted.close();
    }
  });
});
