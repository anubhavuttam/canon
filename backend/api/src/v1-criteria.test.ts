import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import type { MediaType, ProgressUnit } from "@canon/core";
import {
  applySchema,
  catalogueRevisions,
  catalogueSources,
  createOrder,
  externalIds,
  franchises,
  franchiseWorks,
  logEvents,
  openDatabase,
  processOutbox,
  saveOrderRevision,
  userEntries,
  users,
  viewingOrderRevisions,
  works,
  type Database,
} from "@canon/db";
import { buildApp, type App, type AppOptions } from "./app";

/*
 * v1 acceptance criteria that have no code yet (spec section 7), written first as failing tests.
 *
 * Each test is marked `it.fails`: it passes while the feature is missing and fails once the feature
 * works. When you build a feature, remove `.fails` from its tests and make them pass. Route, field
 * and option names follow the spec's proposals (section 11). The agent that builds a feature may
 * rename them, but must keep the behaviour each test checks.
 *
 * Criteria here: 9 and 20 (on-demand import), 10 (work requests), 11 (merge duplicates),
 * 12 (add works and edit editorial content).
 */

/** One record from an on-demand source, as the import API sees it (proposed). */
interface ExternalRecord {
  source: "tmdb" | "tvmaze" | "igdb" | "openlibrary";
  /** TMDB film ID, TVmaze season ID, IGDB slug or Open Library work ID: the IDs the bulk import stores. */
  sourceId: string;
  title: string;
  type: MediaType;
  releaseDate: string | null;
  progressUnit: ProgressUnit;
  totalUnits: number | null;
  coverUrl: string | null;
  /** TMDB adult, or an IGDB game with the erotic theme. */
  adult: boolean;
}

/** Stands in for TMDB, TVmaze, IGDB and Open Library, so the tests never call the network (proposed). */
interface ExternalSources {
  search(q: string): Promise<ExternalRecord[]>;
  fetch(source: ExternalRecord["source"], sourceId: string): Promise<ExternalRecord | null>;
}

const film = (n: number, extra: Partial<ExternalRecord> = {}): ExternalRecord => ({
  source: "tmdb",
  sourceId: String(1000 + n),
  title: `Fake Film ${n}`,
  type: "movie",
  releaseDate: "2010-01-01",
  progressUnit: "none",
  totalUnits: null,
  coverUrl: "https://image.tmdb.org/t/p/w500/fake.jpg",
  adult: false,
  ...extra,
});

const RECORDS: ExternalRecord[] = [
  ...Array.from({ length: 400 }, (_, i) => film(i)),
  film(9001, { title: "Fake Adult Film", adult: true }),
  // A season the bulk import already added (see seed) and a new one.
  { source: "tvmaze", sourceId: "77", title: "Fake Show: Season 1", type: "show", releaseDate: "2015-01-01", progressUnit: "episode", totalUnits: 10, coverUrl: null, adult: false },
  { source: "tvmaze", sourceId: "78", title: "Fake Show: Season 2", type: "show", releaseDate: "2016-01-01", progressUnit: "episode", totalUnits: 10, coverUrl: null, adult: false },
  // An existing TMDB film (see seed).
  film(5000, { title: "Already Here" }),
];

const fakeSources: ExternalSources = {
  search: async (q) => RECORDS.filter((r) => r.title.toLowerCase().includes(q.toLowerCase())),
  fetch: async (source, sourceId) => RECORDS.find((r) => r.source === source && r.sourceId === sourceId) ?? null,
};

let database: Database;
let app: App;
const ids = { editor: "", reader: "", franchise: "", existingFilm: "", existingSeason: "" };

const call = async <T = unknown>(method: "GET" | "POST" | "PATCH" | "PUT", url: string, userId?: string, payload?: unknown) => {
  const res = await app.inject({ method, url, headers: userId ? { "x-user-id": userId } : {}, ...(payload !== undefined && { payload: payload as object }) });
  return { status: res.statusCode, body: (res.body ? res.json() : undefined) as T };
};

const drain = async () => {
  while ((await processOutbox(database.db)) > 0) {
    // keep going
  }
};

const newUser = async (username: string, role: "member" | "editor" = "member") => {
  const [u] = await database.db.insert(users).values({ username, role }).returning();
  return u!.id;
};

const newWork = async (slug: string, values: Partial<typeof works.$inferInsert> = {}) => {
  const [w] = await database.db
    .insert(works)
    .values({ slug, title: slug, type: "movie", progressUnit: "none", releaseDate: "2000-01-01", releaseDatePrecision: "day", ...values })
    .returning();
  return w!.id;
};

beforeAll(async () => {
  database = await openDatabase({ inMemory: true });
  await applySchema(database);
  ids.editor = await newUser("ed", "editor");
  ids.reader = await newUser("reader");
  const [f] = await database.db.insert(franchises).values({ slug: "saga", name: "Saga" }).returning();
  ids.franchise = f!.id;
  ids.existingFilm = await newWork("already-here");
  await database.db.insert(externalIds).values({ workId: ids.existingFilm, source: "tmdb", externalId: "6000" });
  ids.existingSeason = await newWork("fake-show-season-1", { type: "show", progressUnit: "episode", totalUnits: 10 });
  await database.db.insert(externalIds).values({ workId: ids.existingSeason, source: "tvmaze_season", externalId: "77" });

  // Unknown options are ignored until the import API reads them.
  const options: AppOptions & { externalSources: ExternalSources } = { logger: false, rateLimitMax: 100_000, externalSources: fakeSources };
  app = await buildApp(database.db, options);
});

afterAll(async () => {
  await app.close();
  await database.close();
});

describe("criterion 9: on-demand import", () => {
  it.fails("is for signed-in people only", async () => {
    expect((await call("POST", "/works/import", undefined, { source: "tmdb", sourceId: "1000" })).status).toBe(401);
    const res = await call<{ work: { slug: string } }>("POST", "/works/import", ids.reader, { source: "tmdb", sourceId: "1000" });
    expect(res.status).toBe(200);
    expect(res.body.work.slug).toBeTruthy();
    const [source] = await database.db.select().from(catalogueSources).where(eq(catalogueSources.sourceId, "1000"));
    expect(source).toMatchObject({ entity: "work", source: "on_demand:tmdb" });
  });

  it.fails("refuses one person's 21st import in a day with 429", async () => {
    const someone = await newUser("busy");
    for (let i = 1; i <= 20; i++) {
      expect((await call("POST", "/works/import", someone, { source: "tmdb", sourceId: String(1000 + i) })).status).toBe(200);
    }
    expect((await call("POST", "/works/import", someone, { source: "tmdb", sourceId: "1021" })).status).toBe(429);
  });

  it.fails("refuses the site's 301st import in a day with 429", async () => {
    // The two tests above made 21 imports today. Fill the site up to 300, 20 per person.
    let done = 21;
    let n = 100;
    for (let p = 0; done < 300; p++) {
      const person = await newUser(`many${p}`);
      for (let i = 0; i < 20 && done < 300; i++, n++, done++) {
        expect((await call("POST", "/works/import", person, { source: "tmdb", sourceId: String(1000 + n) })).status).toBe(200);
      }
    }
    const late = await newUser("late");
    expect((await call("POST", "/works/import", late, { source: "tmdb", sourceId: String(1000 + n) })).status).toBe(429);
  });

  it.fails("returns the existing work for a known external ID and adds no row", async () => {
    const before = (await database.db.select().from(works)).length;
    const res = await call<{ work: { id: string } }>("POST", "/works/import", ids.reader, { source: "tmdb", sourceId: "6000" });
    expect(res.status).toBe(200);
    expect(res.body.work.id).toBe(ids.existingFilm);
    expect((await database.db.select().from(works)).length).toBe(before);
  });

  it.fails("shows adult results only with the setting on, marked and without a poster, and refuses to import them", async () => {
    const hidden = await call<ExternalRecord[]>("GET", `/search/external?q=${encodeURIComponent("adult film")}`, ids.reader);
    expect(hidden.status).toBe(200);
    expect(hidden.body).toEqual([]);

    expect((await call("PATCH", "/me", ids.reader, { showAdultTitles: true })).status).toBe(200);
    const shown = await call<{ title: string; needsApproval: boolean; coverUrl: string | null }[]>(
      "GET",
      `/search/external?q=${encodeURIComponent("adult film")}`,
      ids.reader,
    );
    expect(shown.body).toEqual([expect.objectContaining({ title: "Fake Adult Film", needsApproval: true, coverUrl: null })]);

    const before = (await database.db.select().from(works)).length;
    expect((await call("POST", "/works/import", ids.reader, { source: "tmdb", sourceId: "10001" })).status).toBe(403);
    expect((await database.db.select().from(works)).length).toBe(before);
  });
});

describe("criterion 20: on-demand TVmaze seasons", () => {
  it.fails("returns the season the bulk import already added", async () => {
    const someone = await newUser("tv1");
    const res = await call<{ work: { id: string } }>("POST", "/works/import", someone, { source: "tvmaze", sourceId: "77" });
    expect(res.status).toBe(200);
    expect(res.body.work.id).toBe(ids.existingSeason);
  });

  it.fails("stores a new season with its tvmaze_season ID", async () => {
    const someone = await newUser("tv2");
    const res = await call<{ work: { id: string } }>("POST", "/works/import", someone, { source: "tvmaze", sourceId: "78" });
    expect(res.status).toBe(200);
    const [row] = await database.db.select().from(externalIds).where(and(eq(externalIds.source, "tvmaze_season"), eq(externalIds.externalId, "78")));
    expect(row?.workId).toBe(res.body.work.id);
  });
});

describe("criterion 10: work requests", () => {
  type Request = { id: string; title: string; status: "open" | "added" | "linked" | "rejected"; reason: string | null; workId: string | null };

  it.fails("lets a signed-in person request a work, and refuses an 11th open request", async () => {
    expect((await call("POST", "/me/requests", undefined, { title: "Nope", medium: "manga" })).status).toBe(401);
    const asker = await newUser("asker");
    for (let i = 1; i <= 10; i++) {
      expect((await call("POST", "/me/requests", asker, { title: `Manga ${i}`, medium: "manga", year: 2000 + i })).status).toBe(200);
    }
    expect((await call("POST", "/me/requests", asker, { title: "Manga 11", medium: "manga" })).status).toBe(409);
    expect((await call<Request[]>("GET", "/me/requests", asker)).body).toHaveLength(10);
  });

  it.fails("lets editors reject or link a request, and the requester sees the status", async () => {
    const asker = await newUser("asker2");
    const a = (await call<Request>("POST", "/me/requests", asker, { title: "Some Comic", medium: "comic" })).body;
    const b = (await call<Request>("POST", "/me/requests", asker, { title: "already here", medium: "movie" })).body;

    expect((await call("GET", "/editor/requests", ids.reader)).status).toBe(403);
    expect((await call<Request[]>("GET", "/editor/requests", ids.editor)).body.map((r) => r.id)).toEqual(expect.arrayContaining([a.id, b.id]));

    expect((await call("POST", `/editor/requests/${a.id}`, ids.reader, { action: "reject", reason: "Not a comic" })).status).toBe(403);
    expect((await call("POST", `/editor/requests/${a.id}`, ids.editor, { action: "reject", reason: "Not a comic" })).status).toBe(200);
    expect((await call("POST", `/editor/requests/${b.id}`, ids.editor, { action: "link", workId: ids.existingFilm })).status).toBe(200);

    const mine = (await call<Request[]>("GET", "/me/requests", asker)).body;
    expect(mine.find((r) => r.id === a.id)).toMatchObject({ status: "rejected", reason: "Not a comic" });
    expect(mine.find((r) => r.id === b.id)).toMatchObject({ status: "linked", workId: ids.existingFilm });
  });

  it.fails("imports the linked record when an editor adds a request that carries a source link", async () => {
    const asker = await newUser("asker3");
    const req = (await call<Request>("POST", "/me/requests", asker, { title: "Fake Film 399", medium: "movie", link: "https://www.themoviedb.org/movie/1399-fake-film" })).body;
    const added = await call<Request>("POST", `/editor/requests/${req.id}`, ids.editor, { action: "add" });
    expect(added.status).toBe(200);
    expect(added.body).toMatchObject({ status: "added" });
    const [row] = await database.db.select().from(externalIds).where(and(eq(externalIds.source, "tmdb"), eq(externalIds.externalId, "1399")));
    expect(row?.workId).toBe(added.body.workId);
  });
});

describe("criterion 11: merge duplicates", () => {
  it.fails("leaves one entry per person, moves diary, sources and order snapshots, and keeps rating totals", async () => {
    const { db } = database;
    const kept = await newWork("kept", { type: "show", progressUnit: "episode", totalUnits: 10 });
    const dup = await newWork("dup", { type: "show", progressUnit: "episode", totalUnits: 10 });
    await db.insert(franchiseWorks).values([
      { franchiseId: ids.franchise, workId: kept, position: 0 },
      { franchiseId: ids.franchise, workId: dup, position: 1 },
    ]);
    await db.insert(catalogueSources).values({
      entity: "work",
      entityId: dup,
      source: "tvmaze",
      sourceId: "999",
      licence: "CC BY-SA",
      fetchedAt: new Date(),
      runId: "test",
    });
    const orderId = await db.transaction(async (tx) => {
      const id = await createOrder(tx, {
        franchiseId: ids.franchise,
        kind: "chronological",
        title: "Chronological order",
        source: "Test",
        steps: [{ workId: dup, placedBy: "test" }, { workId: kept, placedBy: "test" }],
      });
      await saveOrderRevision(tx, id, { status: "published" }, ids.editor, "Approved");
      return id;
    });

    const person = await newUser("merger");
    await call("PUT", `/me/entries/${kept}`, person, { status: "in_progress", progress: 3, rating: 60 });
    await call("PUT", `/me/entries/${dup}`, person, { status: "paused", progress: 7, rating: 80 });
    await drain();

    expect((await call("POST", `/editor/works/${dup}/merge`, ids.reader, { into: kept })).status).toBe(403);
    expect((await call("POST", `/editor/works/${dup}/merge`, ids.editor, { into: kept })).status).toBe(200);
    await drain();

    expect(await db.select().from(works).where(eq(works.id, dup))).toEqual([]);
    const entries = await db.select().from(userEntries).where(eq(userEntries.userId, person));
    expect(entries).toEqual([expect.objectContaining({ workId: kept, progress: 7, status: "paused", rating: 80 })]);
    const diary = await db.select().from(logEvents).where(eq(logEvents.userId, person));
    expect(diary).toHaveLength(2);
    expect(diary.every((d) => d.workId === kept)).toBe(true);
    const sources = await db.select().from(catalogueSources).where(eq(catalogueSources.sourceId, "999"));
    expect(sources.map((s) => s.entityId)).toEqual([kept]);
    const snapshots = await db.select().from(viewingOrderRevisions).where(eq(viewingOrderRevisions.orderId, orderId));
    expect(JSON.stringify(snapshots.map((s) => s.snapshot))).not.toContain(dup);
    const [k] = await db.select().from(works).where(eq(works.id, kept));
    expect({ sum: k!.ratingSum, count: k!.ratingCount }).toEqual({ sum: 80, count: 1 });

    // A rollback to the revision saved before the merge still works.
    const revs = await call<{ revision: number; summary: string }[]>("GET", `/editor/orders/${orderId}/revisions`, ids.editor);
    const approved = revs.body.find((r) => r.summary === "Approved");
    expect((await call("POST", `/editor/orders/${orderId}/rollback`, ids.editor, { revision: approved?.revision })).status).toBe(200);
  });
});

describe("criterion 12: add works and edit editorial content", () => {
  it.fails("adds a missing work and saves a catalogue revision; non-editors get 403", async () => {
    const input = { title: "Missing Manga", type: "manga", releaseDate: "1999-04-01", releaseDatePrecision: "month", progressUnit: "chapter", totalUnits: 50 };
    expect((await call("POST", "/editor/works", ids.reader, input)).status).toBe(403);
    const res = await call<{ id: string }>("POST", "/editor/works", ids.editor, { ...input, franchise: "saga" });
    expect(res.status).toBe(200);
    const revs = await database.db.select().from(catalogueRevisions).where(eq(catalogueRevisions.entityId, res.body.id));
    expect(revs).toHaveLength(1);
    expect(await database.db.select().from(franchiseWorks).where(eq(franchiseWorks.workId, res.body.id))).toHaveLength(1);
  });

  it.fails("edits a franchise's editorial content and saves a catalogue revision; non-editors get 403", async () => {
    const change = { tagline: "One story, every way to tell it", contentNotes: ["Violence"] };
    expect((await call("PATCH", "/editor/franchises/saga", ids.reader, change)).status).toBe(403);
    expect((await call("PATCH", "/editor/franchises/saga", ids.editor, change)).status).toBe(200);
    const [f] = await database.db.select().from(franchises).where(eq(franchises.id, ids.franchise));
    expect(f).toMatchObject(change);
    const revs = await database.db.select().from(catalogueRevisions).where(eq(catalogueRevisions.entityId, ids.franchise));
    expect(revs.length).toBeGreaterThan(0);
  });
});
