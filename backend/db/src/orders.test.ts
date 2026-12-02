import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asc, eq } from "drizzle-orm";
import {
  applySchema,
  franchises,
  franchiseWorks,
  openDatabase,
  placeVagueDates,
  rebuildReleaseOrder,
  viewingOrders,
  viewingOrderSteps,
  workRelations,
  works,
  type Database,
} from "./index";

type Precision = "day" | "month" | "year";
type Relation = Parameters<typeof placeVagueDates>[1][number];

const work = (workId: string, releaseDate: string | null, releaseDatePrecision: Precision | null = releaseDate ? "day" : null) => ({
  workId,
  releaseDate,
  releaseDatePrecision,
});
const rel = (fromWorkId: string, kind: Relation["kind"], toWorkId: string): Relation => ({ fromWorkId, kind, toWorkId });
const sorted = (rows: ReturnType<typeof work>[], relations: Relation[]) => placeVagueDates(rows, relations).map((r) => r.workId);

describe("placing works with a vague date", () => {
  it("puts a sequel known only by year after the film it follows, in the same year", () => {
    const rows = [work("manga", "2003-12-01"), work("film 2", "2006-01-01", "year"), work("film 1", "2006-06-17"), work("anime", "2006-10-03")];
    expect(sorted(rows, [rel("film 2", "sequel", "film 1")])).toEqual(["manga", "film 1", "film 2", "anime"]);
  });

  it("follows chains, and handles adaptations, remakes and months", () => {
    const rows = [work("c", "2007-01-01", "year"), work("b", "2007-01-01", "year"), work("a", "2007-03-05"), work("d", "2007-04-01")];
    expect(sorted(rows, [rel("c", "sequel", "b"), rel("b", "adaptation", "a")])).toEqual(["a", "b", "c", "d"]);
    const months = [work("remake", "2007-03-01", "month"), work("original", "2007-03-05"), work("next", "2007-03-20")];
    expect(sorted(months, [rel("remake", "remake", "original")])).toEqual(["original", "remake", "next"]);
  });

  it("never moves a work out of its own year or month", () => {
    const rows = [work("month", "2006-03-01", "month"), work("year", "2006-01-01", "year"), work("a", "2006-06-17"), work("b", "2007-02-01")];
    expect(sorted(rows, [rel("month", "sequel", "a"), rel("year", "sequel", "b")])).toEqual(["year", "month", "a", "b"]);
  });

  it("leaves exact dates, undated works, prequels and unrelated works alone", () => {
    const rows = [work("vague", "2006-01-01", "year"), work("x", "2006-06-17"), work("y", "2006-06-17"), work("later", "2006-09-01"), work("u1", null), work("u2", null)];
    const relations = [rel("x", "sequel", "y"), rel("x", "sequel", "later"), rel("vague", "prequel", "later"), rel("u1", "sequel", "u2"), rel("vague", "sequel", "u1")];
    expect(sorted(rows, relations)).toEqual(["vague", "x", "y", "later", "u1", "u2"]);
  });

  it("survives relations that form a loop or point outside the franchise", () => {
    const rows = [work("a", "2006-01-01", "year"), work("b", "2006-01-01", "year")];
    expect(sorted(rows, [rel("a", "sequel", "b"), rel("b", "sequel", "a"), rel("a", "sequel", "elsewhere")]).sort()).toEqual(["a", "b"]);
  });
});

describe("rebuildReleaseOrder", () => {
  let database: Database;
  beforeAll(async () => {
    database = await openDatabase({ inMemory: true });
    await applySchema(database);
  });
  afterAll(async () => {
    await database.close();
  });

  it("uses the relations saved in the database", async () => {
    const { db } = database;
    const [franchise] = await db.insert(franchises).values({ slug: "notes", name: "Notes" }).returning();
    const ids: Record<string, string> = {};
    const rows = [
      ["film-2", "2006-01-01", "year"],
      ["film-1", "2006-06-17", "day"],
      ["announced", null, null],
    ] as const;
    for (const [position, [slug, releaseDate, releaseDatePrecision]] of rows.entries()) {
      const [w] = await db.insert(works).values({ slug, title: slug, type: "movie", progressUnit: "none", releaseDate, releaseDatePrecision }).returning();
      ids[slug] = w!.id;
      await db.insert(franchiseWorks).values({ franchiseId: franchise!.id, workId: w!.id, position });
    }
    await db.insert(workRelations).values({ fromWorkId: ids["film-2"]!, toWorkId: ids["film-1"]!, kind: "sequel" });

    await rebuildReleaseOrder(db, franchise!.id);

    const steps = await db
      .select({ slug: works.slug })
      .from(viewingOrderSteps)
      .innerJoin(viewingOrders, eq(viewingOrders.id, viewingOrderSteps.orderId))
      .innerJoin(works, eq(works.id, viewingOrderSteps.workId))
      .where(eq(viewingOrders.franchiseId, franchise!.id))
      .orderBy(asc(viewingOrderSteps.position));
    expect(steps.map((s) => s.slug)).toEqual(["film-1", "film-2", "announced"]);
  });
});
