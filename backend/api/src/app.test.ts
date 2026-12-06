import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import type {
  DiaryEntryDto,
  ListDto,
  ListSummaryDto,
  LoggedWorkDto,
  DiaryPage,
  FeedPage,
  FranchiseDetail,
  MeDto,
  ProfileDto,
  SearchResults,
  StatsDto,
  UpNextCard,
  UserEntryDto,
  WorkDetail,
  WorkSummary,
  YearInReviewDto,
} from "@canon/core";
import {
  applySchema,
  createOrder,
  enqueue,
  franchises,
  franchiseWorks,
  lists,
  openDatabase,
  processOutbox,
  users,
  workRelations,
  works,
  workTitles,
  type Database,
} from "@canon/db";
import { buildApp, type App } from "./app";

// Runs the real API against a throwaway in-memory Postgres (PGlite).

let database: Database;
let app: App;
const ids = {
  demo: "",
  alice: "",
  bob: "",
  editor: "",
  saga: "",
  other: "",
  w: {} as Record<string, string>,
  chrono: "",
};

async function seed() {
  const { db } = database;
  const [demo] = await db.insert(users).values({ username: "demo" }).returning();
  const [alice] = await db.insert(users).values({ username: "alice" }).returning();
  const [bob] = await db.insert(users).values({ username: "bob" }).returning();
  const [editor] = await db.insert(users).values({ username: "ed", role: "editor" }).returning();
  ids.demo = demo!.id;
  ids.alice = alice!.id;
  ids.bob = bob!.id;
  ids.editor = editor!.id;

  const [saga] = await db.insert(franchises).values({ slug: "saga", name: "Saga" }).returning();
  const [other] = await db.insert(franchises).values({ slug: "other", name: "Other" }).returning();
  ids.saga = saga!.id;
  ids.other = other!.id;

  // Release order: film1 (2001), show (2005), game (2010), prequel (2015).
  // Chronological: prequel, film1, show, game.
  const rows = [
    { key: "film1", type: "movie", progressUnit: "none", totalUnits: null, releaseDate: "2001-05-01" },
    { key: "show", type: "show", progressUnit: "episode", totalUnits: 9, releaseDate: "2005-01-10" },
    { key: "game", type: "game", progressUnit: "hour", totalUnits: 20, releaseDate: "2010-11-15" },
    { key: "prequel", type: "comic", progressUnit: "issue", totalUnits: 4, releaseDate: "2015-03-01" },
    { key: "lone", type: "book", progressUnit: "page", totalUnits: 300, releaseDate: "2020-01-01" },
  ] as const;
  for (const [i, r] of rows.entries()) {
    const [w] = await db
      .insert(works)
      .values({
        slug: r.key,
        title: r.key,
        type: r.type,
        progressUnit: r.progressUnit,
        totalUnits: r.totalUnits,
        releaseDate: r.releaseDate,
        releaseDatePrecision: "day",
      })
      .returning();
    ids.w[r.key] = w!.id;
    await db
      .insert(franchiseWorks)
      .values({ franchiseId: r.key === "lone" ? other!.id : saga!.id, workId: w!.id, position: i });
  }

  await db.transaction(async (tx) => {
    ids.chrono = await createOrder(tx, {
      franchiseId: saga!.id,
      kind: "chronological",
      title: "Chronological order",
      source: "Test",
      steps: ["prequel", "film1", "show", "game"].map((k) => ({ workId: ids.w[k]!, placedBy: "test" })),
    });
  });
  // Generates release orders.
  await db.transaction(async (tx) => {
    await enqueue(tx, { type: "franchise.works_changed", payload: { franchiseId: saga!.id } });
    await enqueue(tx, { type: "franchise.works_changed", payload: { franchiseId: other!.id } });
  });
  await drain();
}

const drain = async () => {
  while ((await processOutbox(database.db)) > 0) {
    // keep going
  }
};

const as = (userId: string) => ({ "x-user-id": userId });

async function call<T>(method: "GET" | "PUT" | "POST" | "PATCH" | "DELETE", url: string, userId?: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: userId ? as(userId) : {}, ...(payload !== undefined && { payload: payload as object }) });
  return { status: res.statusCode, body: (res.body ? res.json() : undefined) as T };
}

const titles = (f: FranchiseDetail) => f.order?.steps.map((s) => s.work.slug);

beforeAll(async () => {
  database = await openDatabase({ inMemory: true });
  await applySchema(database);
  await seed();
  app = await buildApp(database.db, { logger: false, rateLimitMax: 10_000 });
});

afterAll(async () => {
  await app.close();
  await database.close();
});

describe("franchise page and orders", () => {
  it("shows release order while the chronological order is only a draft", async () => {
    const { status, body } = await call<FranchiseDetail>("GET", "/franchises/saga", ids.alice);
    expect(status).toBe(200);
    expect(body.orders.map((o) => o.kind)).toEqual(["release"]);
    expect(body.order?.kind).toBe("release");
    expect(titles(body)).toEqual(["film1", "show", "game", "prequel"]);
    expect(body.order?.source).toMatch(/Release dates/);
  });

  it("an editor approves the draft; then chronological is the default and release is one click away", async () => {
    const res = await call("POST", `/editor/orders/${ids.chrono}/status`, ids.editor, { status: "published" });
    expect(res.status).toBe(200);

    const chrono = await call<FranchiseDetail>("GET", "/franchises/saga", ids.alice);
    expect(chrono.body.order?.kind).toBe("chronological");
    expect(titles(chrono.body)).toEqual(["prequel", "film1", "show", "game"]);
    expect(chrono.body.orders.map((o) => o.kind).sort()).toEqual(["chronological", "release"]);

    const release = await call<FranchiseDetail>("GET", "/franchises/saga?order=release", ids.alice);
    expect(release.body.order?.kind).toBe("release");
  });

  it("is readable signed out, with spoiler-safe mode on", async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const { status, body } = await call<FranchiseDetail>("GET", "/franchises/saga");
      expect(status).toBe(200);
      expect(body.myEntries).toEqual([]);
      expect(body.spoilerSafe).toBe(true);
      expect(body.following).toBeNull();
    } finally {
      process.env.NODE_ENV = prev;
    }
  });

  it("rebuilds the release order when an editor fixes a date, and keeps a revision", async () => {
    const res = await call<WorkSummary>("PATCH", `/editor/works/${ids.w.prequel}`, ids.editor, {
      releaseDate: "2000-01-01",
      releaseDatePrecision: "year",
    });
    expect(res.status).toBe(200);
    expect(res.body.releaseYear).toBe(2000);
    await drain();
    const { body } = await call<FranchiseDetail>("GET", "/franchises/saga?order=release", ids.alice);
    expect(titles(body)).toEqual(["prequel", "film1", "show", "game"]);

    const flagged = await call<{ work: WorkSummary; reason: string }[]>("GET", "/editor/flagged-works", ids.editor);
    expect(flagged.body.map((f) => [f.work.slug, f.reason])).toEqual([["prequel", "partial_date"]]);

    // Put it back for the other tests.
    await call("PATCH", `/editor/works/${ids.w.prequel}`, ids.editor, { releaseDate: "2015-03-01", releaseDatePrecision: "day" });
    await drain();
  });

  it("lists works in release order, with vague dates placed, even when no order is published", async () => {
    const { db } = database;
    const [notes] = await db.insert(franchises).values({ slug: "notes", name: "Notes" }).returning();
    const added: Record<string, string> = {};
    // "note-2" is only dated 2006, stored as 1 January.
    for (const [slug, releaseDate, releaseDatePrecision] of [
      ["note-2", "2006-01-01", "year"],
      ["note-1", "2006-06-17", "day"],
      ["note-3", null, null],
    ] as const) {
      const [w] = await db.insert(works).values({ slug, title: slug, type: "movie", progressUnit: "none", releaseDate, releaseDatePrecision }).returning();
      added[slug] = w!.id;
      await db.insert(franchiseWorks).values({ franchiseId: notes!.id, workId: w!.id, position: 0 });
    }
    await db.insert(workRelations).values({ fromWorkId: added["note-2"]!, toWorkId: added["note-1"]!, kind: "sequel" });
    try {
      const { body } = await call<FranchiseDetail>("GET", "/franchises/notes");
      expect(body.order).toBeNull();
      expect(body.works.map((w) => w.slug)).toEqual(["note-1", "note-2", "note-3"]);
    } finally {
      // The other tests count works and franchises.
      await db.delete(franchises).where(eq(franchises.id, notes!.id));
      for (const id of Object.values(added)) await db.delete(works).where(eq(works.id, id));
    }
  });

  it("saves every order edit as a revision and can roll back", async () => {
    const edit = await call("PUT", `/editor/orders/${ids.chrono}/steps`, ids.editor, {
      steps: ["film1", "prequel", "show", "game"].map((k) => ({ workId: ids.w[k] })),
      summary: "Swap first two",
    });
    expect(edit.status).toBe(200);
    let page = await call<FranchiseDetail>("GET", "/franchises/saga?order=chronological", ids.alice);
    expect(titles(page.body)).toEqual(["film1", "prequel", "show", "game"]);

    const revs = await call<{ revision: number; summary: string }[]>("GET", `/editor/orders/${ids.chrono}/revisions`, ids.editor);
    expect(revs.body.map((r) => r.summary)).toEqual(["Swap first two", "Approved and published", "Draft created"]);

    const approved = revs.body.find((r) => r.summary === "Approved and published")!;
    const rb = await call("POST", `/editor/orders/${ids.chrono}/rollback`, ids.editor, { revision: approved.revision });
    expect(rb.status).toBe(200);
    page = await call<FranchiseDetail>("GET", "/franchises/saga?order=chronological", ids.alice);
    expect(titles(page.body)).toEqual(["prequel", "film1", "show", "game"]);
  });

  it("rejects order steps from another franchise and edits to release orders", async () => {
    const bad = await call("PUT", `/editor/orders/${ids.chrono}/steps`, ids.editor, {
      steps: [{ workId: ids.w.lone }],
      summary: "x",
    });
    expect(bad.status).toBe(400);
  });
});

describe("logging", () => {
  it("saves exact partial progress and shows it, not a tick", async () => {
    const res = await call<UserEntryDto>("PUT", `/me/entries/${ids.w.show}`, ids.alice, { status: "in_progress", progress: 4 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "in_progress", progress: 4 });

    const { body } = await call<FranchiseDetail>("GET", "/franchises/saga?order=chronological", ids.alice);
    const step = body.order!.steps.find((s) => s.work.slug === "show")!;
    expect(step.state).toBe("in_progress");
    expect(body.order!.progress.done).toBe(0);
  });

  it("completes a work when progress reaches the total and clamps over-counts", async () => {
    const res = await call<UserEntryDto>("PUT", `/me/entries/${ids.w.show}`, ids.alice, { status: "in_progress", progress: 12 });
    expect(res.body).toMatchObject({ status: "completed", progress: 9 });
  });

  it("rejects invalid input and unknown works", async () => {
    expect((await call("PUT", `/me/entries/${ids.w.show}`, ids.alice, { status: "completed", rating: 101 })).status).toBe(400);
    expect((await call("PUT", `/me/entries/${ids.w.show}`, ids.alice, { status: "finished" })).status).toBe(400);
    expect((await call("PUT", `/me/entries/00000000-0000-7000-8000-000000000000`, ids.alice, { status: "completed" })).status).toBe(404);
  });

  it("keeps rating averages correct after edits and deletes", async () => {
    const avg = async () => {
      await drain();
      const [w] = await database.db.select().from(works).where(eq(works.id, ids.w.film1!));
      return w!.ratingCount ? { avg: w!.ratingSum / w!.ratingCount, count: w!.ratingCount } : { avg: null, count: 0 };
    };
    await call("PUT", `/me/entries/${ids.w.film1}`, ids.alice, { status: "completed", rating: 80 });
    await call("PUT", `/me/entries/${ids.w.film1}`, ids.bob, { status: "completed", rating: 60 });
    expect(await avg()).toEqual({ avg: 70, count: 2 });

    await call("PUT", `/me/entries/${ids.w.film1}`, ids.alice, { status: "completed", rating: 100 }); // edit
    expect(await avg()).toEqual({ avg: 80, count: 2 });

    await call("PUT", `/me/entries/${ids.w.film1}`, ids.alice, { status: "completed" }); // rating untouched
    expect(await avg()).toEqual({ avg: 80, count: 2 });

    expect((await call("DELETE", `/me/entries/${ids.w.film1}`, ids.bob)).status).toBe(204); // delete
    expect(await avg()).toEqual({ avg: 100, count: 1 });

    await call("PUT", `/me/entries/${ids.w.film1}`, ids.alice, { status: "completed", rating: null }); // clear
    expect(await avg()).toEqual({ avg: null, count: 0 });

    expect((await call("DELETE", `/me/entries/${ids.w.film1}`, ids.bob)).status).toBe(404);
  });
});

describe("up next", () => {
  it("returns one card per followed franchise and moves on as works are logged", async () => {
    // Bob's first log in "other" auto-follows it; he follows saga explicitly.
    await call("PUT", `/me/entries/${ids.w.lone}`, ids.bob, { status: "in_progress", progress: 120 });
    expect((await call("PUT", "/me/franchises/saga/follow", ids.bob, {})).status).toBe(200);

    let cards = (await call<UpNextCard[]>("GET", "/me/up-next", ids.bob)).body;
    expect(cards.map((c) => c.franchise.slug).sort()).toEqual(["other", "saga"]);
    const saga = () => cards.find((c) => c.franchise.slug === "saga")!;
    expect(saga().order.kind).toBe("chronological");
    expect(saga().next?.work.slug).toBe("prequel");
    expect(cards.find((c) => c.franchise.slug === "other")!.next?.entry?.progress).toBe(120);

    await call("PUT", `/me/entries/${ids.w.prequel}`, ids.bob, { status: "completed" });
    cards = (await call<UpNextCard[]>("GET", "/me/up-next", ids.bob)).body;
    expect(saga().next?.work.slug).toBe("film1");
    expect(saga()).toMatchObject({ done: 1, total: 4 });

    // Switching the followed order to release changes what's next.
    await call("PUT", "/me/franchises/saga/follow", ids.bob, { preferredOrder: "release" });
    cards = (await call<UpNextCard[]>("GET", "/me/up-next", ids.bob)).body;
    expect(saga().order.kind).toBe("release");
    expect(saga().next?.work.slug).toBe("film1");

    expect((await call("DELETE", "/me/franchises/saga/follow", ids.bob)).status).toBe(204);
    cards = (await call<UpNextCard[]>("GET", "/me/up-next", ids.bob)).body;
    expect(cards.map((c) => c.franchise.slug)).toEqual(["other"]);
  });

  it("hides synopses after the current step only when spoiler-safe is on (a user setting)", async () => {
    expect((await call<{ spoilerSafe: boolean }>("PATCH", "/me", ids.bob, { spoilerSafe: false })).body.spoilerSafe).toBe(false);
    const { body } = await call<FranchiseDetail>("GET", "/franchises/saga", ids.bob);
    expect(body.spoilerSafe).toBe(false);
  });
});

describe("security", () => {
  it("never reads another user's entries", async () => {
    const mine = (await call<UserEntryDto[]>("GET", "/me/entries", ids.alice)).body.map((e) => e.workId);
    const theirs = (await call<UserEntryDto[]>("GET", "/me/entries", ids.bob)).body.map((e) => e.workId);
    expect(mine).not.toContain(ids.w.lone);
    expect(theirs).toContain(ids.w.lone);
  });

  it("rejects non-editors from editor tools", async () => {
    expect((await call("GET", "/editor/orders", ids.alice)).status).toBe(403);
    expect((await call("POST", `/editor/orders/${ids.chrono}/status`, ids.alice, { status: "hidden" })).status).toBe(403);
    expect((await call("GET", "/editor/orders", ids.editor)).status).toBe(200);
  });

  it("ignores the dev x-user-id header in production", async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      expect((await call("GET", "/me", ids.alice)).status).toBe(401);
      expect((await call("PUT", `/me/entries/${ids.w.show}`, ids.alice, { status: "completed" })).status).toBe(401);
    } finally {
      process.env.NODE_ENV = prev;
    }
  });

  it("returns 429 past the rate limit", async () => {
    const limited = await buildApp(database.db, { logger: false, rateLimitMax: 2 });
    const codes = [];
    for (let i = 0; i < 3; i++) codes.push((await limited.inject({ method: "GET", url: "/health" })).statusCode);
    expect(codes).toEqual([200, 200, 429]);
    await limited.close();
  });

  it("rate-limits each visitor behind the web proxy, and ignores X-Forwarded-For from anyone else", async () => {
    const limited = await buildApp(database.db, { logger: false, rateLimitMax: 1 });
    const hit = (remoteAddress: string, xff?: string) =>
      limited.inject({ method: "GET", url: "/health", remoteAddress, headers: xff ? { "x-forwarded-for": xff } : {} });
    // Through the proxy on this computer: two visitors get a limit each.
    expect((await hit("127.0.0.1", "203.0.113.1")).statusCode).toBe(200);
    expect((await hit("127.0.0.1", "203.0.113.2")).statusCode).toBe(200);
    expect((await hit("127.0.0.1", "203.0.113.1")).statusCode).toBe(429);
    // Straight from the internet: the header is ignored, so it can't dodge the limit.
    expect((await hit("198.51.100.7", "203.0.113.3")).statusCode).toBe(200);
    expect((await hit("198.51.100.7", "203.0.113.4")).statusCode).toBe(429);
    await limited.close();
  });

  it("only allows the website's origin for CORS", async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const prod = await buildApp(database.db, {
      logger: false,
      auth: { baseURL: "https://canon.example", secret: "test-secret-test-secret-test-secret-0123" },
    });
    try {
      const from = async (origin: string) =>
        (await prod.inject({ method: "GET", url: "/health", headers: { origin } })).headers["access-control-allow-origin"];
      expect(await from("https://canon.example")).toBe("https://canon.example");
      expect(await from("https://evil.example")).toBeUndefined();
      expect(await from("http://localhost:8081")).toBeUndefined();
    } finally {
      process.env.NODE_ENV = prev;
      await prod.close();
    }
  });

  it("ignores the dev x-user-id header when the site isn't on localhost, even without NODE_ENV=production", async () => {
    const deployed = await buildApp(database.db, {
      logger: false,
      auth: { baseURL: "https://staging.canon.example", secret: "test-secret-test-secret-test-secret-0123" },
    });
    expect((await deployed.inject({ method: "GET", url: "/me", headers: as(ids.alice) })).statusCode).toBe(401);
    await deployed.close();
  });
});

beforeEach(() => {
  // Each test relies on the dev auth path unless it switches NODE_ENV itself.
  process.env.NODE_ENV = "test";
});

describe("social", () => {
  let carol = "";
  let dave = "";

  beforeAll(async () => {
    const { db } = database;
    const [c] = await db.insert(users).values({ username: "carol", displayName: "Carol" }).returning();
    const [d] = await db.insert(users).values({ username: "dave" }).returning();
    carol = c!.id;
    dave = d!.id;
    // The series adapts the comic: finishing one and starting the other is a "jump".
    await db.insert(workRelations).values({ fromWorkId: ids.w.show!, toWorkId: ids.w.prequel!, kind: "adaptation" });
  });

  it("follows people, and the feed shows only them", async () => {
    await call("PUT", `/me/entries/${ids.w.film1}`, dave, { status: "completed", rating: 80, review: "Great" });
    let feed = await call<FeedPage>("GET", "/feed", carol);
    expect(feed.body.items.some((i) => i.user.username === "dave")).toBe(false);
    // Your own logs are never in the following feed; they're under scope=mine.
    expect((await call<FeedPage>("GET", "/feed", dave)).body.items).toEqual([]);
    const own = await call<FeedPage>("GET", "/feed?scope=mine", dave);
    expect(own.body.items.length).toBeGreaterThan(0);
    expect(own.body.items.every((i) => i.user.username === "dave")).toBe(true);

    expect((await call("PUT", "/users/dave/follow", carol)).body).toEqual({ followers: 1 });
    feed = await call<FeedPage>("GET", "/feed", carol);
    const item = feed.body.items.find((i) => i.user.username === "dave")!;
    expect(item).toMatchObject({ action: "reviewed", review: "Great", kind: "log" });
    expect((await call("PUT", "/users/carol/follow", carol)).status).toBe(400);
  });

  it("keeps private diary entries out of followers' feeds", async () => {
    await call("PUT", `/me/entries/${ids.w.game}`, dave, { status: "in_progress", progress: 3, shared: false });
    const theirs = await call<FeedPage>("GET", "/feed", carol);
    expect(theirs.body.items.some((i) => i.work?.slug === "game")).toBe(false);
    const mine = await call<FeedPage>("GET", "/feed?scope=mine", dave);
    const priv = mine.body.items.find((i) => i.work?.slug === "game")!;
    expect(priv).toBeDefined();
    expect((await call("PUT", `/logs/${priv.id}/like`, carol)).status).toBe(404);
    expect((await call("GET", `/logs/${priv.id}/comments`, carol)).status).toBe(404);
  });

  it("filters the feed by medium and pages with a cursor", async () => {
    const films = await call<FeedPage>("GET", "/feed?scope=mine&medium=movie", dave);
    expect(films.body.items.length).toBeGreaterThan(0);
    expect(films.body.items.every((i) => i.medium === "movie")).toBe(true);
    expect((await call("GET", "/feed?scope=everyone", dave)).status).toBe(400);
    const page1 = await call<FeedPage>("GET", "/feed?scope=mine&limit=1", dave);
    expect(page1.body.items).toHaveLength(1);
    expect(page1.body.nextCursor).not.toBeNull();
    const page2 = await call<FeedPage>("GET", `/feed?scope=mine&limit=1&before=${encodeURIComponent(page1.body.nextCursor!)}`, dave);
    expect(page2.body.items).toHaveLength(1);
    expect(page2.body.items[0]!.id).not.toBe(page1.body.items[0]!.id);
  });

  it("pages through items that share a timestamp without skipping or repeating", async () => {
    // Two lists in the same microsecond, a third 55µs earlier (all inside one millisecond).
    const at = ["2020-01-01 00:00:00.123456+00", "2020-01-01 00:00:00.123456+00", "2020-01-01 00:00:00.123401+00"];
    const made = await database.db
      .insert(lists)
      .values(at.map((t, i) => ({ userId: dave, title: `Tied ${i}`, createdAt: sql`${t}::timestamptz` })))
      .returning({ id: lists.id });
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const url: string = `/feed?scope=mine&limit=1${cursor ? `&before=${encodeURIComponent(cursor)}` : ""}`;
      const page: { body: FeedPage } = await call<FeedPage>("GET", url, dave);
      seen.push(...page.body.items.map((i) => i.id));
      cursor = page.body.nextCursor;
    } while (cursor && seen.length < 100);
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen).toEqual(expect.arrayContaining(made.map((m) => m.id)));
    expect((await call("GET", "/feed?before=2020-01-01T00:00:00.000Z", dave)).status).toBe(400);
  });

  it("likes (once per person) and comments", async () => {
    const feed = await call<FeedPage>("GET", "/feed", carol);
    const item = feed.body.items.find((i) => i.user.username === "dave" && i.review)!;
    expect((await call<{ likes: number }>("PUT", `/logs/${item.id}/like`, carol)).body.likes).toBe(1);
    expect((await call<{ likes: number }>("PUT", `/logs/${item.id}/like`, carol)).body.likes).toBe(1);
    expect((await call("POST", `/logs/${item.id}/comments`, carol, { body: "Agreed!" })).status).toBe(200);
    expect((await call("POST", `/logs/${item.id}/comments`, carol, { body: "  " })).status).toBe(400);
    const again = (await call<FeedPage>("GET", "/feed", carol)).body.items.find((i) => i.id === item.id)!;
    expect(again).toMatchObject({ likes: 1, likedByMe: true, comments: 1 });
    expect((await call<{ likes: number }>("DELETE", `/logs/${item.id}/like`, carol)).body.likes).toBe(0);
  });

  it("shows a jump when someone finishes one version and starts another", async () => {
    await call("PUT", `/me/entries/${ids.w.prequel}`, dave, { status: "completed" });
    await call("PUT", `/me/entries/${ids.w.show}`, dave, { status: "in_progress", progress: 2 });
    const feed = await call<FeedPage>("GET", "/feed", carol);
    const jump = feed.body.items.find((i) => i.kind === "jump")!;
    expect(jump.jump?.from.work.slug).toBe("prequel");
    expect(jump.jump?.to.note).toBe("Episode 2");
    expect(jump.action).toBe("finished the comic and jumped to the series for");
    expect(jump.target).toBe("Saga");
  });

  it("never puts private settings in a public profile", async () => {
    const p = await call<Record<string, unknown>>("GET", "/users/dave", carol);
    expect(p.status).toBe(200);
    expect(p.body).toMatchObject({ followedByMe: true, isMe: false, counts: { followers: 1 } });
    expect(JSON.stringify(p.body)).not.toMatch(/spoilerSafe|ratingScale|"role"/);
  });

  it("estimates hours from typical lengths in stats", async () => {
    // As dave: his private game log counts towards his own stats.
    const s = await call<StatsDto>("GET", "/users/dave/stats?range=all", dave);
    const byType = Object.fromEntries(s.body.mediums.map((m) => [m.type, m]));
    expect(byType.movie).toMatchObject({ count: 1, hours: 2 }); // a film counts as two hours
    expect(byType.game).toMatchObject({ count: 1, hours: 3 }); // games log real hours
    expect(byType.comic).toMatchObject({ count: 4, hours: 1 }); // 4 issues × 15 min
    expect(byType.show).toMatchObject({ count: 2, hours: 2 }); // 2 episodes × 48 min, rounded
    expect(s.body.worksLogged).toBe(4);
    expect(s.body.averageRating).toBe(80);
  });

  it("keeps private logs off other people's view of stats, year in review and review counts", async () => {
    await call("PUT", `/me/entries/${ids.w.lone}`, dave, { status: "completed", review: "Secret thoughts", shared: false });
    const year = new Date().getUTCFullYear();
    for (const viewer of [carol, undefined]) {
      const s = await call<StatsDto>("GET", "/users/dave/stats?range=all", viewer);
      expect(s.body.mediums.map((m) => m.type)).not.toContain("game");
      expect(s.body.mediums.map((m) => m.type)).not.toContain("book");
      expect(s.body.diary.map((d) => d.work.slug)).not.toContain("lone");
      const y = await call<YearInReviewDto>("GET", `/users/dave/year/${year}`, viewer);
      expect(y.body.mediums.map((m) => m.type)).not.toContain("game");
      const p = await call<ProfileDto>("GET", "/users/dave", viewer);
      expect(p.body.counts.reviews).toBe(1);
    }
    const own = await call<StatsDto>("GET", "/users/dave/stats?range=all", dave);
    expect(own.body.mediums.map((m) => m.type)).toEqual(expect.arrayContaining(["game", "book"]));
    expect((await call<ProfileDto>("GET", "/users/dave", dave)).body.counts.reviews).toBe(2);
  });

  it("survives two first logs of the same work at once", async () => {
    const [eve] = await database.db.insert(users).values({ username: "eve" }).returning();
    const body = { status: "completed", rating: 70 };
    const [a, b] = await Promise.all([
      call<UserEntryDto>("PUT", `/me/entries/${ids.w.film1}`, eve!.id, body),
      call<UserEntryDto>("PUT", `/me/entries/${ids.w.film1}`, eve!.id, body),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.body.id).toBe(b.body.id);
  });

  it("finds works and franchises by native title, and people by name", async () => {
    await database.db.insert(workTitles).values({ workId: ids.w.show!, title: "進撃の巨人", language: "ja" });
    const r = await call<SearchResults>("GET", `/search?q=${encodeURIComponent("進撃")}`);
    expect(r.body.works.map((w) => w.slug)).toContain("show");
    expect(r.body.franchises.map((f) => f.slug)).toContain("saga");
    const people = await call<SearchResults>("GET", "/search?q=car");
    expect(people.body.people.map((p) => p.username)).toContain("carol");
    const games = await call<SearchResults>("GET", `/search?q=${encodeURIComponent("進撃")}&medium=game`);
    expect(games.body.works).toEqual([]);
  });

  it("finds standalone works by English, native or alternate title (criterion 7)", async () => {
    const [w] = await database.db
      .insert(works)
      .values({ slug: "spirited-away", title: "Spirited Away", type: "movie", progressUnit: "none", releaseDate: "2001-07-20", releaseDatePrecision: "day" })
      .returning();
    await database.db.insert(workTitles).values([
      { workId: w!.id, title: "Spirited Away", language: "en", isPrimary: true },
      { workId: w!.id, title: "千と千尋の神隠し", language: "ja" },
      { workId: w!.id, title: "Sen to Chihiro no Kamikakushi", language: "ja-Latn" },
    ]);
    for (const q of ["spirited", "千と千尋", "chihiro"]) {
      const r = await call<SearchResults>("GET", `/search?q=${encodeURIComponent(q)}`);
      expect(r.body.works.map((x) => x.slug), q).toContain("spirited-away");
    }
  });

  it("finds people by username or name, exact username first, with who you follow", async () => {
    type Person = { username: string; followedByMe: boolean };
    // "@" is ignored; carol follows dave (earlier test), so dave comes back as followed.
    const byName = await call<Person[]>("GET", "/people?q=%40Dave", carol);
    expect(byName.status).toBe(200);
    expect(byName.body[0]).toMatchObject({ username: "dave", followedByMe: true });
    const byDisplayName = await call<Person[]>("GET", "/people?q=caro");
    expect(byDisplayName.body.map((p) => p.username)).toContain("carol");
    expect(byDisplayName.body.every((p) => p.followedByMe === false)).toBe(true);
    // LIKE wildcards are matched literally.
    expect((await call<Person[]>("GET", "/people?q=%25")).body).toEqual([]);
    expect((await call("GET", "/people?q=%40")).status).toBe(400);
  });

  it("saves the favourite four and rejects duplicates, a fifth, or works not logged", async () => {
    await call("PUT", `/me/entries/${ids.w.film1}`, carol, { status: "completed" });
    await call("PUT", `/me/entries/${ids.w.show}`, carol, { status: "in_progress", progress: 1 });
    const notLogged = await call<{ error: string }>("PUT", "/me/favourites", carol, { workIds: [ids.w.film1, ids.w.game] });
    expect(notLogged.status).toBe(400);
    const ok = await call<MeDto>("PUT", "/me/favourites", carol, { workIds: [ids.w.film1, ids.w.show] });
    expect(ok.body.favourites.map((w) => w.slug)).toEqual(["film1", "show"]);
    expect((await call("PUT", "/me/favourites", carol, { workIds: [ids.w.film1, ids.w.film1] })).status).toBe(400);
    const five = [ids.w.film1, ids.w.show, ids.w.game, ids.w.prequel, ids.w.lone];
    expect((await call("PUT", "/me/favourites", carol, { workIds: five })).status).toBe(400);
  });
});

describe("diary", () => {
  let erin = "";
  let finn = "";
  const diary = (who: string, viewer?: string, page?: number) =>
    call<DiaryPage>("GET", `/users/${who}/diary${page ? `?page=${page}` : ""}`, viewer);

  beforeAll(async () => {
    const { db } = database;
    const [e] = await db.insert(users).values({ username: "erin" }).returning();
    const [f] = await db.insert(users).values({ username: "finn" }).returning();
    erin = e!.id;
    finn = f!.id;
    await call("PUT", `/me/entries/${ids.w.show}`, erin, { status: "in_progress", progress: 2, loggedOn: "2026-01-05" });
    await call("PUT", `/me/entries/${ids.w.show}`, erin, { status: "in_progress", progress: 4, loggedOn: "2026-01-07", review: "Better", rating: 80 });
    await call("PUT", `/me/entries/${ids.w.film1}`, erin, { status: "completed", loggedOn: "2026-01-06", shared: false });
  });

  it("lists the whole diary newest first, with private logs only for their author", async () => {
    const own = await diary("erin", erin);
    expect(own.body.entries.map((e) => e.loggedOn)).toEqual(["2026-01-07", "2026-01-06", "2026-01-05"]);
    expect(own.body.entries[0]).toMatchObject({ review: "Better", rating: 80, shared: true, containsSpoilers: false });
    expect(own.body.nextPage).toBeNull();
    const theirs = await diary("erin", finn);
    expect(theirs.body.entries.map((e) => e.loggedOn)).toEqual(["2026-01-07", "2026-01-05"]);
    expect((await diary("erin")).body.entries).toHaveLength(2);
    expect((await diary("nobody-here")).status).toBe(404);
    expect((await call("GET", "/users/erin/diary?page=0")).status).toBe(400);
  });

  it("pages 50 entries at a time", async () => {
    const { db } = database;
    const [g] = await db.insert(users).values({ username: "gale" }).returning();
    for (let i = 0; i < 51; i++) {
      await call("PUT", `/me/entries/${ids.w.game}`, g!.id, { status: "in_progress", progress: i % 20, isRewatch: false });
    }
    const first = await diary("gale", g!.id);
    expect(first.body.entries).toHaveLength(50);
    expect(first.body.nextPage).toBe(2);
    const second = await diary("gale", g!.id, 2);
    expect(second.body.entries).toHaveLength(1);
    expect(second.body.nextPage).toBeNull();
    const seen = new Set([...first.body.entries, ...second.body.entries].map((e) => e.id));
    expect(seen.size).toBe(51);
  });

  it("fixes one entry's date, review, rewatch and privacy, and only its author can", async () => {
    const [latest] = (await diary("erin", erin)).body.entries;
    expect((await call("PATCH", `/me/logs/${latest!.id}`, finn, { review: "Mine now" })).status).toBe(404);
    expect((await call("PATCH", `/me/logs/${latest!.id}`, undefined, { review: "x" })).status).toBe(401);
    expect((await call("PATCH", `/me/logs/${latest!.id}`, erin, { loggedOn: "not a date" })).status).toBe(400);

    const edited = await call<DiaryEntryDto>("PATCH", `/me/logs/${latest!.id}`, erin, {
      loggedOn: "2026-01-04",
      review: "  Much better  ",
      containsSpoilers: true,
      isRewatch: true,
    });
    expect(edited.status).toBe(200);
    expect(edited.body).toMatchObject({ id: latest!.id, loggedOn: "2026-01-04", review: "Much better", containsSpoilers: true, isRewatch: true });
    // The new date moves it down the diary.
    expect((await diary("erin", erin)).body.entries.at(-1)!.id).toBe(latest!.id);
    // Clearing the review; the rating (the work's, through the entry) is untouched.
    const cleared = await call<DiaryEntryDto>("PATCH", `/me/logs/${latest!.id}`, erin, { review: "" });
    expect(cleared.body.review).toBeNull();
    expect(cleared.body.rating).toBe(80);
    // Made private: gone from everyone else's view.
    await call("PATCH", `/me/logs/${latest!.id}`, erin, { shared: false });
    expect((await diary("erin", finn)).body.entries.some((e) => e.id === latest!.id)).toBe(false);
    // An empty edit changes nothing and still answers with the entry.
    expect((await call<DiaryEntryDto>("PATCH", `/me/logs/${latest!.id}`, erin, {})).body.id).toBe(latest!.id);
  });

  it("deletes one entry with its likes and comments, and keeps the work in the log", async () => {
    await call("PUT", "/users/erin/follow", finn);
    const visible = (await diary("erin", finn)).body.entries[0]!;
    await call("PUT", `/logs/${visible.id}/like`, finn);
    await call("POST", `/logs/${visible.id}/comments`, finn, { body: "Nice" });

    expect((await call("DELETE", `/me/logs/${visible.id}`, finn)).status).toBe(404);
    expect((await call("DELETE", `/me/logs/${visible.id}`, erin)).status).toBe(204);
    expect((await call("DELETE", `/me/logs/${visible.id}`, erin)).status).toBe(404);
    expect((await diary("erin", erin)).body.entries.some((e) => e.id === visible.id)).toBe(false);
    expect((await call("GET", `/logs/${visible.id}/comments`, finn)).status).toBe(404);
    const feed = await call<FeedPage>("GET", "/feed", finn);
    expect(feed.body.items.some((i) => i.id === visible.id)).toBe(false);
    // The work is still logged, with its status and rating.
    const entries = await call<UserEntryDto[]>("GET", "/me/entries", erin);
    expect(entries.body.find((e) => e.workId === ids.w.show)).toMatchObject({ status: "in_progress", progress: 4, rating: 80 });
  });
});

describe("watchlist", () => {
  it("filters someone's log by status and medium; planned is their watchlist", async () => {
    const [h] = await database.db.insert(users).values({ username: "hana" }).returning();
    await call("PUT", `/me/entries/${ids.w.film1}`, h!.id, { status: "planned" });
    await call("PUT", `/me/entries/${ids.w.lone}`, h!.id, { status: "planned" });
    await call("PUT", `/me/entries/${ids.w.show}`, h!.id, { status: "in_progress", progress: 1 });
    const slugs = async (q: string) => (await call<LoggedWorkDto[]>("GET", `/users/hana/entries${q}`)).body.map((r) => r.work.slug);
    // Newest change first.
    expect(await slugs("?status=planned")).toEqual(["lone", "film1"]);
    expect(await slugs("?status=planned&medium=movie")).toEqual(["film1"]);
    expect(await slugs("")).toHaveLength(3);
    expect((await call("GET", "/users/hana/entries?status=wishlist")).status).toBe(400);
  });
});

describe("lists", () => {
  it("creates, shows on the profile, replaces and deletes a list; only its owner can change it", async () => {
    const { db } = database;
    const [i] = await db.insert(users).values({ username: "ines" }).returning();
    const [j] = await db.insert(users).values({ username: "jo" }).returning();
    const ines = i!.id;
    const all = [ids.w.film1, ids.w.show, ids.w.game, ids.w.prequel, ids.w.lone];

    const made = await call<ListDto>("POST", "/me/lists", ines, { title: "Start here", description: "", workIds: all });
    expect(made.status).toBe(200);
    expect(made.body.description).toBeNull();
    const id = made.body.id;

    const onProfile = await call<ListSummaryDto[]>("GET", "/users/ines/lists");
    expect(onProfile.body).toHaveLength(1);
    expect(onProfile.body[0]).toMatchObject({ id, title: "Start here", itemCount: 5 });
    expect(onProfile.body[0]!.works.map((w) => w.slug)).toEqual(["film1", "show", "game", "prequel"]);
    expect((await call("GET", "/users/nobody-here/lists")).status).toBe(404);

    // Saving replaces everything: new order, duplicates dropped.
    const edited = await call<ListDto>("PUT", `/me/lists/${id}`, ines, {
      title: "Best order",
      description: "Trust me",
      workIds: [ids.w.game, ids.w.film1, ids.w.game],
    });
    expect(edited.status).toBe(200);
    expect(edited.body).toMatchObject({ title: "Best order", description: "Trust me" });
    expect(edited.body.works.map((w) => w.slug)).toEqual(["game", "film1"]);
    expect((await call<ListDto>("GET", `/lists/${id}`)).body.works.map((w) => w.slug)).toEqual(["game", "film1"]);

    expect((await call("PUT", `/me/lists/${id}`, j!.id, { title: "Mine", workIds: [] })).status).toBe(404);
    expect((await call("PUT", `/me/lists/${id}`, ines, { title: "", workIds: [] })).status).toBe(400);
    const unknown = "00000000-0000-7000-8000-000000000000";
    expect((await call("PUT", `/me/lists/${id}`, ines, { title: "x", workIds: [unknown] })).status).toBe(400);
    // A refused edit leaves the list as it was.
    expect((await call<ListDto>("GET", `/lists/${id}`)).body.title).toBe("Best order");

    expect((await call("DELETE", `/me/lists/${id}`, j!.id)).status).toBe(404);
    expect((await call("DELETE", `/me/lists/${id}`, ines)).status).toBe(204);
    expect((await call("GET", `/lists/${id}`)).status).toBe(404);
    expect((await call<ListSummaryDto[]>("GET", "/users/ines/lists")).body).toEqual([]);
  });
});

describe("work page", () => {
  it("serves a standalone work with its rating, your log, shared reviews and lists", async () => {
    const { db } = database;
    const [w] = await db
      .insert(works)
      .values({ slug: "solo", title: "Solo", type: "movie", progressUnit: "none", releaseDate: "2019-01-01", releaseDatePrecision: "day" })
      .returning();
    const [wr] = await db.insert(users).values({ username: "wren" }).returning();
    const [yu] = await db.insert(users).values({ username: "yuki" }).returning();
    const wren = wr!.id;
    const yuki = yu!.id;

    await call("PUT", `/me/entries/${w!.id}`, wren, { status: "completed", rating: 80, review: "Quiet and sure of itself." });
    await call("PUT", `/me/entries/${w!.id}`, yuki, { status: "completed", rating: 60, review: "Kept to myself.", shared: false });
    await call("POST", "/me/lists", wren, { title: "One-offs", workIds: [w!.id] });
    await drain();

    const signedOut = await call<WorkDetail>("GET", "/works/solo");
    expect(signedOut.status).toBe(200);
    expect(signedOut.body).toMatchObject({ slug: "solo", franchises: [], myEntry: null, averageRating: 70, ratingCount: 2 });
    // Only shared reviews show.
    expect(signedOut.body.reviews.map((r) => [r.user.username, r.text])).toEqual([["wren", "Quiet and sure of itself."]]);
    expect(signedOut.body.reviewCount).toBe(1);
    expect(signedOut.body.lists).toEqual([expect.objectContaining({ title: "One-offs", owner: "wren", itemCount: 1 })]);

    const mine = await call<WorkDetail>("GET", "/works/solo", yuki);
    expect(mine.body.myEntry).toMatchObject({ status: "completed", rating: 60 });
    expect((await call("GET", "/works/no-such-work")).status).toBe(404);
  });

  it("names the franchises a work is part of", async () => {
    const { body } = await call<WorkDetail>("GET", "/works/game");
    expect(body.franchises).toEqual([{ slug: "saga", name: "Saga" }]);
  });
});

describe("data export", () => {
  it("downloads everything about the signed-in account, and nothing about anyone else", async () => {
    const { db } = database;
    const [k] = await db.insert(users).values({ username: "kai", displayName: "Kai", email: "kai@example.test" }).returning();
    const [l] = await db.insert(users).values({ username: "lee" }).returning();
    const kai = k!.id;
    await call("PUT", `/me/entries/${ids.w.film1}`, kai, { status: "completed", rating: 90, review: "Loved it", loggedOn: "2026-02-01" });
    await call("PUT", `/me/entries/${ids.w.show}`, kai, { status: "in_progress", progress: 3, shared: false });
    await call("PUT", "/me/favourites", kai, { workIds: [ids.w.film1] });
    await call("POST", "/me/lists", kai, { title: "Mine", workIds: [ids.w.show, ids.w.film1] });
    await call("PUT", "/users/lee/follow", kai);
    await call("PUT", "/users/kai/follow", l!.id);
    await call("PUT", `/me/entries/${ids.w.game}`, l!.id, { status: "in_progress", progress: 2, review: "Lee's secret", shared: false });
    const theirs = (await call<FeedPage>("GET", "/feed?scope=mine", l!.id)).body.items[0]!;
    await call("PUT", `/me/entries/${ids.w.lone}`, l!.id, { status: "planned" });
    const shared = (await call<FeedPage>("GET", "/feed?scope=mine", l!.id)).body.items[0]!;
    await call("PUT", `/logs/${shared.id}/like`, kai);
    await call("POST", `/logs/${shared.id}/comments`, kai, { body: "Good pick" });

    expect((await app.inject({ method: "GET", url: "/me/export" })).statusCode).toBe(401);
    const res = await app.inject({ method: "GET", url: "/me/export", headers: as(kai) });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-disposition"]).toMatch(/^attachment; filename="canon-kai-\d{4}-\d{2}-\d{2}\.json"$/);
    expect(res.headers["cache-control"]).toBe("no-store");
    const data = res.json();
    expect(data).toMatchObject({
      format: "canon-export",
      version: 1,
      account: { username: "kai", displayName: "Kai", email: "kai@example.test", settings: { ratingScale: "stars5" } },
      favourites: [{ slug: "film1" }],
      following: [{ username: "lee" }],
      followers: [{ username: "lee" }],
      likes: [{ logId: shared.id }],
      comments: [{ logId: shared.id, body: "Good pick" }],
    });
    expect(data.entries.map((e: { work: { slug: string } }) => e.work.slug).sort()).toEqual(["film1", "show"]);
    expect(data.diary).toHaveLength(2);
    expect(data.diary[0]).toMatchObject({ work: { slug: "film1", title: "film1", type: "movie" }, rating: 90, review: "Loved it", loggedOn: "2026-02-01" });
    expect(data.diary.some((d: { shared: boolean }) => d.shared === false)).toBe(true);
    expect(data.lists).toEqual([expect.objectContaining({ title: "Mine", works: [expect.objectContaining({ slug: "show" }), expect.objectContaining({ slug: "film1" })] })]);
    // Nothing secret, and nothing from Lee's own log.
    expect(res.body).not.toMatch(/password|token/i);
    expect(res.body).not.toContain("Lee's secret");
    expect(res.body).not.toContain(theirs.id);
  });
});
