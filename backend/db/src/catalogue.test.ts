import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import {
  applySchema,
  catalogueRuns,
  catalogueSources,
  externalIds,
  franchises,
  franchiseWorks,
  importCatalogue,
  openDatabase,
  processOutbox,
  promoteCatalogue,
  stageCatalogue,
  viewingOrders,
  viewingOrderSteps,
  workRelations,
  works,
  workTitles,
  type Database,
} from "./index";

// The same fixture is checked against the Python models in data-engineering/tests.
const fixture = JSON.parse(readFileSync(new URL("../../../data-engineering/tests/fixtures/sample-bundle.json", import.meta.url), "utf8"));
const bundle = (runId: string, change?: (b: typeof fixture) => void) => {
  const copy = structuredClone(fixture);
  copy.runId = runId;
  change?.(copy);
  return copy;
};

let database: Database;
const db = () => database.db;
const workBySlug = async (slug: string) => (await db().select().from(works).where(eq(works.slug, slug)))[0];

beforeAll(async () => {
  database = await openDatabase({ inMemory: true });
  await applySchema(database);
});

afterAll(async () => {
  await database.close();
});

describe("catalogue import", () => {
  it("stages a bundle, then promotes it into franchises, works, IDs, titles and relations", async () => {
    const result = await importCatalogue(db(), bundle("run-1"));
    expect(result).toMatchObject({ franchisesCreated: 1, worksCreated: 4, worksUpdated: 0, relationsAdded: 2, franchiseLinksAdded: 4 });

    const [franchise] = await db().select().from(franchises).where(eq(franchises.slug, "sample-saga"));
    expect(franchise!.name).toBe("Sample Saga");

    const book = await workBySlug("sample-saga-book");
    expect(book).toMatchObject({ type: "book", title: "Sample Saga", releaseDate: "1990-01-01", releaseDatePrecision: "year", releaseYear: 1990, totalUnits: 412 });
    const season1 = await workBySlug("sample-saga-season-1");
    expect(season1).toMatchObject({ type: "anime", progressUnit: "episode", totalUnits: 12 });

    const ids = await db().select().from(externalIds).where(eq(externalIds.workId, book!.id));
    expect(ids.map((i) => `${i.source}:${i.externalId}`).sort()).toEqual(["openlibrary:OL900010W", "wikidata:Q900010"]);

    const titles = await db().select().from(workTitles).where(eq(workTitles.workId, season1!.id));
    expect(titles.map((t) => [t.title, t.language, t.isPrimary])).toEqual(
      expect.arrayContaining([
        ["Sample Saga: Season 1", "en", true],
        ["サンプル・サーガ", "ja", false],
      ]),
    );

    const rels = await db().select().from(workRelations).where(eq(workRelations.fromWorkId, season1!.id));
    expect(rels).toEqual([{ fromWorkId: season1!.id, toWorkId: book!.id, kind: "adaptation" }]);

    const sources = await db().select().from(catalogueSources).where(eq(catalogueSources.entityId, book!.id));
    expect(sources.map((s) => s.source).sort()).toEqual(["openlibrary", "wikidata"]);
    expect(sources.every((s) => s.runId === "run-1")).toBe(true);

    const [run] = await db().select().from(catalogueRuns).where(eq(catalogueRuns.runId, "run-1"));
    expect(run!.status).toBe("promoted");
  });

  it("queues a release-order rebuild for each franchise", async () => {
    while ((await processOutbox(db())) > 0) {
      // drain
    }
    const [franchise] = await db().select().from(franchises).where(eq(franchises.slug, "sample-saga"));
    const [order] = await db()
      .select()
      .from(viewingOrders)
      .where(and(eq(viewingOrders.franchiseId, franchise!.id), eq(viewingOrders.slug, "release")));
    const steps = await db().select().from(viewingOrderSteps).where(eq(viewingOrderSteps.orderId, order!.id));
    expect(steps).toHaveLength(4);
  });

  it("re-importing matches works by external ID and only fills empty fields, keeping editors' changes", async () => {
    const season2 = await workBySlug("sample-saga-season-2");
    // An editor fixes the title; the source later adds a synopsis and an episode count.
    await db().update(works).set({ title: "Sample Saga: Second Season" }).where(eq(works.id, season2!.id));
    const book = await workBySlug("sample-saga-book");
    await db().update(works).set({ synopsis: "Written by an editor." }).where(eq(works.id, book!.id));

    const result = await importCatalogue(
      db(),
      bundle("run-2", (b) => {
        const s2 = b.works.find((w: { key: string }) => w.key === "tvmaze_season:900022");
        s2.synopsis = "The war spreads.";
        s2.totalUnits = 10;
        s2.title = "Sample Saga: Season 2 (renamed upstream)";
        b.works.find((w: { key: string }) => w.key === "wikidata:Q900010").synopsis = "Upstream rewrite.";
      }),
    );
    expect(result).toMatchObject({ franchisesCreated: 0, worksCreated: 0, relationsAdded: 0, franchiseLinksAdded: 0 });
    expect(result.worksUpdated).toBe(1);

    expect(await workBySlug("sample-saga-season-2")).toMatchObject({ title: "Sample Saga: Second Season", synopsis: "The war spreads.", totalUnits: 10 });
    expect((await workBySlug("sample-saga-book"))!.synopsis).toBe("Written by an editor.");
    expect(await db().select().from(works)).toHaveLength(4);
  });

  it("gives a new work a free slug when its slug is already taken by another work", async () => {
    const result = await importCatalogue(
      db(),
      bundle("run-3", (b) => {
        b.works = [{ ...b.works[3], key: "wikidata:Q900040", externalIds: [{ source: "wikidata", id: "Q900040" }], title: "Sample Saga II" }];
        b.franchiseWorks = [{ franchise: "franchise:sample-saga", work: "wikidata:Q900040", position: 4 }];
        b.relations = [];
      }),
    );
    expect(result.worksCreated).toBe(1);
    expect((await workBySlug("sample-saga-game-2"))!.title).toBe("Sample Saga II");
  });

  it("reuses a one-season show's work as Season 1 when a second season airs", async () => {
    const show = {
      key: "wikidata:Q900050",
      slug: "sample-show",
      type: "show",
      title: "Sample Show",
      progressUnit: "episode",
      totalUnits: 8,
      externalIds: [
        { source: "wikidata", id: "Q900050" },
        { source: "tvmaze", id: "950" },
        { source: "tvmaze_season", id: "9501" },
      ],
    };
    const link = (work: string, position: number) => ({ franchise: "franchise:sample-saga", work, position });
    await importCatalogue(
      db(),
      bundle("show-1", (b) => {
        b.works = [show];
        b.franchiseWorks = [link(show.key, 10)];
        b.relations = [];
      }),
    );
    const before = await workBySlug("sample-show");

    // Next run: the show is split into seasons; Season 1 carries only its TVmaze season ID.
    const result = await importCatalogue(
      db(),
      bundle("show-2", (b) => {
        b.works = [
          { ...show, key: "tvmaze_season:9501", slug: "sample-show-season-1", title: "Sample Show: Season 1", externalIds: [{ source: "tvmaze_season", id: "9501" }] },
          { ...show, key: "tvmaze_season:9502", slug: "sample-show-season-2", title: "Sample Show: Season 2", externalIds: [{ source: "tvmaze_season", id: "9502" }] },
        ];
        b.franchiseWorks = [link("tvmaze_season:9501", 10), link("tvmaze_season:9502", 11)];
        b.relations = [{ from: "tvmaze_season:9502", to: "tvmaze_season:9501", kind: "sequel", source: "tvmaze" }];
      }),
    );
    expect(result.worksCreated).toBe(1);
    expect(await workBySlug("sample-show-season-1")).toBeUndefined();
    const season2 = await workBySlug("sample-show-season-2");
    const [rel] = await db().select().from(workRelations).where(eq(workRelations.fromWorkId, season2!.id));
    expect(rel).toMatchObject({ toWorkId: before!.id, kind: "sequel" });
  });

  it("rejects a malformed bundle before anything is written, and won't promote a run twice", async () => {
    await expect(stageCatalogue(db(), bundle("bad", (b) => (b.works[0].type = "podcast")))).rejects.toThrow();
    await expect(stageCatalogue(db(), bundle("bad", (b) => (b.works[0].coverUrl = "javascript:alert(1)")))).rejects.toThrow();
    await expect(stageCatalogue(db(), bundle("bad", (b) => (b.works[0].coverUrl = "http://example.com/a.jpg")))).rejects.toThrow(/https/);
    await expect(stageCatalogue(db(), bundle("bad", (b) => (b.relations[0].to = "wikidata:Q404")))).rejects.toThrow(/unknown work/);
    expect(await db().select().from(catalogueRuns).where(eq(catalogueRuns.runId, "bad"))).toEqual([]);

    await expect(promoteCatalogue(db(), "run-1")).rejects.toThrow(/already promoted/);
    await expect(stageCatalogue(db(), bundle("run-1"))).rejects.toThrow(/already promoted/);
  });

  it("keeps an existing franchise link's position", async () => {
    const [franchise] = await db().select().from(franchises).where(eq(franchises.slug, "sample-saga"));
    const book = await workBySlug("sample-saga-book");
    await db()
      .update(franchiseWorks)
      .set({ position: 99 })
      .where(and(eq(franchiseWorks.franchiseId, franchise!.id), eq(franchiseWorks.workId, book!.id)));
    await importCatalogue(db(), bundle("run-4"));
    const [link] = await db()
      .select()
      .from(franchiseWorks)
      .where(and(eq(franchiseWorks.franchiseId, franchise!.id), eq(franchiseWorks.workId, book!.id)));
    expect(link!.position).toBe(99);
  });
});

// Criterion 13 (new in v1): the pipeline drafts chronological orders from Wikidata series positions
// (P1545), and promotion saves each as a draft only when the franchise has no chronological order.
// Marked `it.fails` until promotion reads the proposed `chronologicalDrafts` field: remove `.fails`
// when you build it. The field name is a proposal; the behaviour is the criterion.
describe("chronological drafts (criterion 13)", () => {
  const draftsFor = (steps: string[]) => (b: typeof fixture) => {
    b.chronologicalDrafts = [{ franchise: "franchise:sample-saga", source: "wikidata:P1545", steps }];
  };
  const chronological = async () => {
    const [franchise] = await db().select().from(franchises).where(eq(franchises.slug, "sample-saga"));
    const [order] = await db()
      .select()
      .from(viewingOrders)
      .where(and(eq(viewingOrders.franchiseId, franchise!.id), eq(viewingOrders.slug, "chronological")));
    return order;
  };

  it.fails("saves a draft that nobody sees until an editor publishes it", async () => {
    await importCatalogue(db(), bundle("run-chrono-1", draftsFor(["wikidata:Q900010", "tvmaze_season:900021", "wikidata:Q900030"])));
    const order = await chronological();
    expect(order).toBeDefined();
    expect(order!.status).toBe("draft");
    const steps = await db().select().from(viewingOrderSteps).where(eq(viewingOrderSteps.orderId, order!.id));
    expect(steps).toHaveLength(3);
  });

  it.fails("never overwrites an existing chronological order", async () => {
    const before = await chronological();
    expect(before).toBeDefined();
    const stepsBefore = await db().select().from(viewingOrderSteps).where(eq(viewingOrderSteps.orderId, before!.id));
    await importCatalogue(db(), bundle("run-chrono-2", draftsFor(["wikidata:Q900030", "wikidata:Q900010"])));
    const stepsAfter = await db().select().from(viewingOrderSteps).where(eq(viewingOrderSteps.orderId, before!.id));
    expect(stepsAfter).toEqual(stepsBefore);
  });
});
