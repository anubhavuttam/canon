import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { MeDto } from "@canon/core";
import {
  applySchema,
  authAccounts,
  authSessions,
  follows,
  logEvents,
  openDatabase,
  userEntries,
  users,
  works,
  type Database,
} from "@canon/db";
import { eq } from "drizzle-orm";
import { buildApp, type App } from "./app";
import { authConfigFromEnv } from "./better-auth";

// Sign-up, sign-in, sign-out and password reset through Better Auth, against in-memory Postgres.

const WEB = "http://localhost:3000";
let database: Database;
let app: App;
const resets: { email: string; url: string; token: string }[] = [];

beforeAll(async () => {
  database = await openDatabase({ inMemory: true });
  await applySchema(database);
  app = await buildApp(database.db, {
    logger: false,
    rateLimitMax: 10_000,
    auth: { baseURL: WEB, secret: "test-secret-test-secret-test-secret-0123", google: null, sendResetPassword: async (r) => void resets.push(r) },
  });
});

afterAll(async () => {
  await app.close();
  await database.close();
});

/** Cookie header for the next request, from a response's Set-Cookie headers. */
function cookieFrom(res: { headers: Record<string, unknown> }): string {
  const raw = res.headers["set-cookie"];
  const list = Array.isArray(raw) ? raw : raw ? [String(raw)] : [];
  return list.map((c: string) => c.split(";")[0]).join("; ");
}

const post = (url: string, payload: unknown, cookie?: string) =>
  app.inject({
    method: "POST",
    url: `/api/auth${url}`,
    headers: { origin: WEB, "content-type": "application/json", ...(cookie && { cookie }) },
    payload: JSON.stringify(payload),
  });

const me = (cookie?: string, extra: Record<string, string> = {}) =>
  app.inject({ method: "GET", url: "/me", headers: { ...(cookie && { cookie }), ...extra } });

async function signUp(username: string, password = "correct horse battery") {
  const res = await post("/sign-up/email", { email: `${username}@example.com`, name: `${username} Name`, username, password });
  return { res, cookie: cookieFrom(res) };
}

describe("sign-up and sign-in", () => {
  it("signs up with email, name, username and password, and is signed in straight away", async () => {
    const { res, cookie } = await signUp("Mara_Reads");
    expect(res.statusCode).toBe(200);
    expect(cookie).toContain("better-auth.session_token=");

    const profile = await me(cookie);
    expect(profile.statusCode).toBe(200);
    const body = profile.json<MeDto>();
    // Usernames are stored lowercase; the typed form is kept for display.
    expect(body.username).toBe("mara_reads");
    expect(body.displayName).toBe("Mara_Reads Name");

    const [row] = await database.db.select().from(users).where(eq(users.username, "mara_reads"));
    expect(row!.displayUsername).toBe("Mara_Reads");
    expect(row!.role).toBe("member");
  });

  it("signs in with either the email or the username, and rejects a wrong password", async () => {
    await signUp("ivy");
    const byEmail = await post("/sign-in/email", { email: "ivy@example.com", password: "correct horse battery" });
    expect(byEmail.statusCode).toBe(200);
    expect((await me(cookieFrom(byEmail))).json<MeDto>().username).toBe("ivy");

    const byUsername = await post("/sign-in/username", { username: "IVY", password: "correct horse battery" });
    expect(byUsername.statusCode).toBe(200);

    const wrong = await post("/sign-in/email", { email: "ivy@example.com", password: "nope nope nope" });
    expect(wrong.statusCode).toBe(401);
    expect(cookieFrom(wrong)).toBe("");
  });

  it("rejects a taken username or email, and a short password", async () => {
    await signUp("taken");
    expect((await signUp("taken")).res.statusCode).toBeGreaterThanOrEqual(400);
    const sameEmail = await post("/sign-up/email", { email: "taken@example.com", name: "X", username: "other_name", password: "correct horse battery" });
    expect(sameEmail.statusCode).toBeGreaterThanOrEqual(400);
    expect((await signUp("shortpw", "short")).res.statusCode).toBe(400);
  });

  it("signs out: the old cookie stops working and the session row is gone", async () => {
    const { cookie } = await signUp("leaver");
    expect((await me(cookie)).statusCode).toBe(200);
    const out = await post("/sign-out", {}, cookie);
    expect(out.statusCode).toBe(200);
    expect((await me(cookie)).statusCode).toBe(401);
    const [user] = await database.db.select().from(users).where(eq(users.username, "leaver"));
    expect(await database.db.select().from(authSessions).where(eq(authSessions.userId, user!.id))).toEqual([]);
  });

  it("gives accounts made without a username (Google sign-ups) a free one from their email", async () => {
    await signUp("jo");
    const first = await post("/sign-up/email", { email: "Jo+canon@example.com", name: "Jo", password: "correct horse battery" });
    expect(first.statusCode).toBe(200);
    // "jo" is taken, so a number is added.
    const name = (await me(cookieFrom(first))).json<MeDto>().username;
    expect(name).toMatch(/^jocanon$|^jo\d+$/);
    expect(name).not.toBe("jo");
  });

  it("is signed out with no cookie: there is no default demo user any more", async () => {
    expect((await me()).statusCode).toBe(401);
  });

  it("keeps the session in production while ignoring the dev x-user-id header", async () => {
    const { cookie } = await signUp("prod_user");
    const [other] = await database.db.select().from(users).where(eq(users.username, "ivy"));
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      expect((await me(undefined, { "x-user-id": other!.id })).statusCode).toBe(401);
      expect((await me(cookie)).json<MeDto>().username).toBe("prod_user");
    } finally {
      process.env.NODE_ENV = prev;
    }
  });

  it("requires a real secret unless the site runs on localhost in development", () => {
    const saved = { url: process.env.BETTER_AUTH_URL, secret: process.env.BETTER_AUTH_SECRET, env: process.env.NODE_ENV };
    const restore = (key: string, value: string | undefined) => (value === undefined ? delete process.env[key] : (process.env[key] = value));
    try {
      delete process.env.BETTER_AUTH_SECRET;
      process.env.NODE_ENV = "development";
      process.env.BETTER_AUTH_URL = "http://localhost:3000";
      expect(() => authConfigFromEnv()).not.toThrow();
      // A deploy that forgot NODE_ENV=production still fails closed.
      process.env.BETTER_AUTH_URL = "https://staging.canon.example";
      expect(() => authConfigFromEnv()).toThrow(/BETTER_AUTH_SECRET/);
      process.env.NODE_ENV = "production";
      process.env.BETTER_AUTH_URL = "http://localhost:3000";
      expect(() => authConfigFromEnv()).toThrow(/BETTER_AUTH_SECRET/);
      process.env.BETTER_AUTH_SECRET = "a-real-secret-a-real-secret-a-real-secret";
      expect(() => authConfigFromEnv()).not.toThrow();
    } finally {
      restore("BETTER_AUTH_URL", saved.url);
      restore("BETTER_AUTH_SECRET", saved.secret);
      restore("NODE_ENV", saved.env);
    }
  });

  it("reports which sign-in options are on", async () => {
    const res = await app.inject({ method: "GET", url: "/auth-providers" });
    expect(res.json()).toEqual({ google: false });
  });
});

describe("password reset", () => {
  it("emails a link, and the token sets a new password once", async () => {
    const { cookie: oldSession } = await signUp("forgetful", "old password 123");
    const ask = await post("/request-password-reset", { email: "forgetful@example.com", redirectTo: `${WEB}/reset-password` });
    expect(ask.statusCode).toBe(200);
    const sent = resets.find((r) => r.email === "forgetful@example.com");
    expect(sent?.token).toBeTruthy();

    const reset = await post("/reset-password", { token: sent!.token, newPassword: "new password 456" });
    expect(reset.statusCode).toBe(200);
    // Sessions from before the reset are ended.
    expect((await me(oldSession)).statusCode).toBe(401);
    expect((await post("/sign-in/email", { email: "forgetful@example.com", password: "old password 123" })).statusCode).toBe(401);
    expect((await post("/sign-in/email", { email: "forgetful@example.com", password: "new password 456" })).statusCode).toBe(200);
    // The token is single-use.
    expect((await post("/reset-password", { token: sent!.token, newPassword: "third password 789" })).statusCode).toBe(400);
  });

  it("answers the same for an unknown email, so it can't be used to find accounts", async () => {
    const before = resets.length;
    const ask = await post("/request-password-reset", { email: "nobody@example.com", redirectTo: `${WEB}/reset-password` });
    expect(ask.statusCode).toBe(200);
    expect(resets.length).toBe(before);
  });
});

describe("account deletion", () => {
  const del = (cookie: string | undefined, payload: unknown, extra: Record<string, string> = {}) =>
    app.inject({
      method: "DELETE",
      url: "/me",
      headers: { "content-type": "application/json", ...(cookie && { cookie }), ...extra },
      payload: JSON.stringify(payload),
    });
  const userRow = async (username: string) => (await database.db.select().from(users).where(eq(users.username, username)))[0];

  it("needs the account's password, and leaves the account alone without it", async () => {
    const { cookie } = await signUp("careful");
    expect((await me(cookie)).json<MeDto>().hasPassword).toBe(true);

    const none = await del(cookie, {});
    expect(none.statusCode).toBe(400);
    expect(none.json().error).toMatch(/password/i);
    const wrong = await del(cookie, { password: "not my password" });
    expect(wrong.statusCode).toBe(400);
    expect(wrong.json().error).toBe("That password isn't right.");

    expect(await userRow("careful")).toBeDefined();
    expect((await me(cookie)).statusCode).toBe(200);
  });

  it("deletes the account and everything logged with it, fixes rating totals and signs out", async () => {
    const [work] = await database.db
      .insert(works)
      .values({ slug: "deletion-test-film", type: "movie", title: "Deletion Test Film", progressUnit: "none" })
      .returning();
    const keeper = await signUp("keeper");
    const leaver = await signUp("gone_for_good");
    const rate = (cookie: string, rating: number) =>
      app.inject({
        method: "PUT",
        url: `/me/entries/${work!.id}`,
        headers: { cookie, "content-type": "application/json" },
        payload: JSON.stringify({ status: "completed", rating, review: "Fine." }),
      });
    expect((await rate(keeper.cookie, 80)).statusCode).toBe(200);
    expect((await rate(leaver.cookie, 60)).statusCode).toBe(200);
    expect((await app.inject({ method: "PUT", url: "/users/keeper/follow", headers: { cookie: leaver.cookie } })).statusCode).toBeLessThan(300);
    const totals = async () =>
      (await database.db.select({ sum: works.ratingSum, count: works.ratingCount }).from(works).where(eq(works.id, work!.id)))[0];
    expect(await totals()).toEqual({ sum: 140, count: 2 });
    const leaverId = (await userRow("gone_for_good"))!.id;

    const res = await del(leaver.cookie, { password: "correct horse battery" });
    expect(res.statusCode).toBe(204);
    // The browser's sign-in cookie is cleared.
    expect(String(res.headers["set-cookie"])).toMatch(/better-auth\.session_token=; Path=\/; Max-Age=0/);

    expect(await userRow("gone_for_good")).toBeUndefined();
    expect(await database.db.select().from(userEntries).where(eq(userEntries.userId, leaverId))).toEqual([]);
    expect(await database.db.select().from(logEvents).where(eq(logEvents.userId, leaverId))).toEqual([]);
    expect(await database.db.select().from(follows).where(eq(follows.followerId, leaverId))).toEqual([]);
    expect(await database.db.select().from(authSessions).where(eq(authSessions.userId, leaverId))).toEqual([]);
    // Only the other person's rating is left in the work's average.
    expect(await totals()).toEqual({ sum: 80, count: 1 });

    expect((await me(leaver.cookie)).statusCode).toBe(401);
    const signIn = await post("/sign-in/email", { email: "gone_for_good@example.com", password: "correct horse battery" });
    expect(signIn.statusCode).toBe(401);
    // The username and email are free again.
    expect((await signUp("gone_for_good")).res.statusCode).toBe(200);
  });

  it("lets a Google-only account delete itself with a recent sign-in, and asks for a fresh one otherwise", async () => {
    const { cookie } = await signUp("googler");
    const id = (await userRow("googler"))!.id;
    // Turn the account into one with no password, as a Google sign-up has.
    await database.db
      .update(authAccounts)
      .set({ providerId: "google", accountId: "google-googler", password: null })
      .where(eq(authAccounts.userId, id));
    expect((await me(cookie)).json<MeDto>().hasPassword).toBe(false);

    await database.db
      .update(authSessions)
      .set({ createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) })
      .where(eq(authSessions.userId, id));
    const stale = await del(cookie, {});
    expect(stale.statusCode).toBe(400);
    expect(stale.json().error).toMatch(/sign in again/);

    await database.db.update(authSessions).set({ createdAt: new Date() }).where(eq(authSessions.userId, id));
    expect((await del(cookie, {})).statusCode).toBe(204);
    expect(await userRow("googler")).toBeUndefined();
  });

  it("can't be done with the dev x-user-id header, or through Better Auth's own endpoint", async () => {
    const { cookie } = await signUp("sturdy");
    const id = (await userRow("sturdy"))!.id;
    expect((await del(undefined, { password: "correct horse battery" }, { "x-user-id": id })).statusCode).toBe(401);
    expect((await post("/delete-user", { password: "correct horse battery" }, cookie)).statusCode).toBe(404);
    expect(await userRow("sturdy")).toBeDefined();
  });
});
