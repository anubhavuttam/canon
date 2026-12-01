import { and, eq, or, sql } from "drizzle-orm";
import { z } from "zod";
import { DATE_PRECISIONS, MEDIA_TYPES, PROGRESS_UNITS, RELATION_KINDS } from "@canon/core";
import type { Db, Tx } from "./client";
import { enqueue } from "./outbox";
import {
  catalogueRuns,
  catalogueSources,
  externalIds,
  franchises,
  franchiseWorks,
  workRelations,
  works,
  workTitles,
} from "./schema";

/**
 * Catalogue imports from data-engineering/ (see docs/phase-1-technical-plan.md, "Load and promote").
 *
 * 1. stageCatalogue: the pipeline's checked bundle is saved in staging.catalogue_runs, untouched.
 * 2. promoteCatalogue: one transaction copies it into the product tables and queues release-order
 *    rebuilds. Existing works are matched by external ID (Wikidata, TVmaze season, TMDB…), never by
 *    title. Imports only fill empty fields, so anything an editor has set is kept.
 *
 * The bundle shape matches data-engineering/src/canon_data/models.py; both sides check the shared
 * fixture data-engineering/tests/fixtures/sample-bundle.json.
 */

const provenance = z.object({
  source: z.string().min(1),
  sourceId: z.string().min(1),
  licence: z.string().min(1),
  fetchedAt: z.string().min(1),
  fields: z.array(z.string()).default([]),
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const catalogueBundleSchema = z.object({
  version: z.literal(1),
  runId: z.string().min(1),
  generatedAt: z.string().min(1),
  sources: z.array(z.object({ source: z.string(), licence: z.string(), url: z.string(), attribution: z.string().nullish() })),
  franchises: z.array(
    z.object({
      key: z.string().min(1),
      slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
      name: z.string().min(1),
      description: z.string().nullish(),
      provenance: z.array(provenance).default([]),
    }),
  ),
  works: z.array(
    z.object({
      key: z.string().min(1),
      slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
      type: z.enum(MEDIA_TYPES),
      title: z.string().min(1),
      synopsis: z.string().nullish(),
      releaseDate: isoDate.nullish(),
      releaseDatePrecision: z.enum(DATE_PRECISIONS).nullish(),
      progressUnit: z.enum(PROGRESS_UNITS),
      totalUnits: z.number().int().positive().nullish(),
      // Shown in <img src>: https only (no javascript:, data: or mixed content).
      coverUrl: z
        .string()
        .url()
        .refine((u) => u.startsWith("https://"), "cover URLs must use https")
        .nullish(),
      altTitles: z.array(z.object({ title: z.string().min(1), language: z.string().nullish() })).default([]),
      externalIds: z.array(z.object({ source: z.string().min(1), id: z.string().min(1) })).default([]),
      provenance: z.array(provenance).default([]),
    }),
  ),
  franchiseWorks: z.array(z.object({ franchise: z.string(), work: z.string(), position: z.number().int().nonnegative() })),
  relations: z.array(z.object({ from: z.string(), to: z.string(), kind: z.enum(RELATION_KINDS), source: z.string() })),
  rejects: z.array(z.object({ source: z.string(), sourceId: z.string(), reason: z.string() })).default([]),
  report: z.record(z.unknown()).default({}),
});

export type CatalogueBundle = z.infer<typeof catalogueBundleSchema>;

export interface PromoteResult {
  runId: string;
  franchisesCreated: number;
  worksCreated: number;
  worksUpdated: number;
  worksUnchanged: number;
  relationsAdded: number;
  franchiseLinksAdded: number;
  /** External IDs already attached to a different work; left as they are. */
  idConflicts: { source: string; id: string; work: string }[];
}

/** Checks the bundle and saves it in staging. Re-staging a run replaces it until it is promoted. */
export async function stageCatalogue(db: Db, input: unknown): Promise<CatalogueBundle> {
  const bundle = catalogueBundleSchema.parse(input);
  const keys = new Set(bundle.works.map((w) => w.key));
  const franchiseKeys = new Set(bundle.franchises.map((f) => f.key));
  for (const fw of bundle.franchiseWorks) {
    if (!keys.has(fw.work) || !franchiseKeys.has(fw.franchise)) throw new Error(`franchise link to an unknown key: ${fw.franchise} → ${fw.work}`);
  }
  for (const r of bundle.relations) {
    if (!keys.has(r.from) || !keys.has(r.to)) throw new Error(`relation to an unknown work: ${r.from} → ${r.to}`);
  }

  const [existing] = await db.select({ status: catalogueRuns.status }).from(catalogueRuns).where(eq(catalogueRuns.runId, bundle.runId));
  if (existing?.status === "promoted") throw new Error(`run ${bundle.runId} is already promoted`);
  const values = { generatedAt: new Date(bundle.generatedAt), bundle, report: bundle.report, status: "staged" as const };
  await db
    .insert(catalogueRuns)
    .values({ runId: bundle.runId, ...values })
    .onConflictDoUpdate({ target: catalogueRuns.runId, set: { ...values, stagedAt: new Date() } });
  return bundle;
}

async function freeSlug(tx: Tx, slug: string): Promise<string> {
  const taken = new Set(
    (await tx.select({ slug: works.slug }).from(works).where(or(eq(works.slug, slug), sql`${works.slug} LIKE ${`${slug}-%`}`))).map((r) => r.slug),
  );
  if (!taken.has(slug)) return slug;
  for (let n = 2; ; n++) if (!taken.has(`${slug}-${n}`)) return `${slug}-${n}`;
}

/** Copies a staged run into the product tables in one transaction. */
export async function promoteCatalogue(db: Db, runId: string): Promise<PromoteResult> {
  return db.transaction(async (tx) => {
    const [run] = await tx.select().from(catalogueRuns).where(eq(catalogueRuns.runId, runId));
    if (!run) throw new Error(`run ${runId} is not staged`);
    if (run.status === "promoted") throw new Error(`run ${runId} is already promoted`);
    const bundle = catalogueBundleSchema.parse(run.bundle);
    const result: PromoteResult = {
      runId,
      franchisesCreated: 0,
      worksCreated: 0,
      worksUpdated: 0,
      worksUnchanged: 0,
      relationsAdded: 0,
      franchiseLinksAdded: 0,
      idConflicts: [],
    };

    const recordSources = async (entity: "work" | "franchise", entityId: string, list: CatalogueBundle["works"][number]["provenance"]) => {
      for (const p of list) {
        const values = { licence: p.licence, fields: p.fields, fetchedAt: new Date(p.fetchedAt), runId };
        await tx
          .insert(catalogueSources)
          .values({ entity, entityId, source: p.source, sourceId: p.sourceId, ...values })
          .onConflictDoUpdate({ target: [catalogueSources.entity, catalogueSources.entityId, catalogueSources.source, catalogueSources.sourceId], set: values });
      }
    };

    // Franchises, by slug (slugs come from franchises.toml and stay stable). Editorial fields are never touched.
    const franchiseIds = new Map<string, string>();
    for (const f of bundle.franchises) {
      const [found] = await tx.select({ id: franchises.id, description: franchises.description }).from(franchises).where(eq(franchises.slug, f.slug));
      let id = found?.id;
      if (!id) {
        const [row] = await tx.insert(franchises).values({ slug: f.slug, name: f.name, description: f.description ?? null }).returning({ id: franchises.id });
        id = row!.id;
        result.franchisesCreated++;
      } else if (!found!.description && f.description) {
        await tx.update(franchises).set({ description: f.description }).where(eq(franchises.id, id));
      }
      franchiseIds.set(f.key, id);
      await recordSources("franchise", id, f.provenance);
    }

    // Works already in Canon, found by any of their external IDs.
    const pairs = bundle.works.flatMap((w) => w.externalIds.map((e) => `${e.source}\u0000${e.id}`));
    const owner = new Map<string, string>();
    for (let i = 0; i < pairs.length; i += 500) {
      const chunk = pairs.slice(i, i + 500).map((p) => p.split("\u0000") as [string, string]);
      const rows = await tx
        .select({ source: externalIds.source, externalId: externalIds.externalId, workId: externalIds.workId })
        .from(externalIds)
        .where(or(...chunk.map(([source, id]) => and(eq(externalIds.source, source), eq(externalIds.externalId, id)))));
      for (const r of rows) owner.set(`${r.source}\u0000${r.externalId}`, r.workId);
    }

    const workIds = new Map<string, string>();
    for (const w of bundle.works) {
      const releaseYear = w.releaseDate ? Number(w.releaseDate.slice(0, 4)) : null;
      const existingId = w.externalIds.map((e) => owner.get(`${e.source}\u0000${e.id}`)).find(Boolean);
      let workId: string;

      if (existingId) {
        workId = existingId;
        const [current] = await tx.select().from(works).where(eq(works.id, workId));
        // Only empty fields are filled: editors' changes and earlier imports win.
        const fill: Partial<typeof works.$inferInsert> = {};
        if (!current!.synopsis && w.synopsis) fill.synopsis = w.synopsis;
        if (!current!.coverUrl && w.coverUrl) fill.coverUrl = w.coverUrl;
        if (current!.totalUnits == null && w.totalUnits) fill.totalUnits = w.totalUnits;
        if (!current!.releaseDate && w.releaseDate) {
          Object.assign(fill, { releaseDate: w.releaseDate, releaseDatePrecision: w.releaseDatePrecision ?? "day", releaseYear });
        }
        if (Object.keys(fill).length) {
          await tx.update(works).set({ ...fill, updatedAt: new Date() }).where(eq(works.id, workId));
          result.worksUpdated++;
        } else {
          result.worksUnchanged++;
        }
      } else {
        const [row] = await tx
          .insert(works)
          .values({
            slug: await freeSlug(tx, w.slug),
            type: w.type,
            title: w.title,
            synopsis: w.synopsis ?? null,
            releaseDate: w.releaseDate ?? null,
            releaseDatePrecision: w.releaseDate ? (w.releaseDatePrecision ?? "day") : null,
            releaseYear,
            progressUnit: w.progressUnit,
            totalUnits: w.totalUnits ?? null,
            coverUrl: w.coverUrl ?? null,
          })
          .returning({ id: works.id });
        workId = row!.id;
        result.worksCreated++;
        await tx.insert(workTitles).values({ workId, title: w.title, language: "en", isPrimary: true });
      }
      workIds.set(w.key, workId);

      // Alternate and native titles, so search finds them.
      if (w.altTitles.length) {
        const have = new Set(
          (await tx.select({ title: workTitles.title, language: workTitles.language }).from(workTitles).where(eq(workTitles.workId, workId))).map(
            (t) => `${t.title}\u0000${t.language ?? ""}`,
          ),
        );
        const add = w.altTitles.filter((t) => !have.has(`${t.title}\u0000${t.language ?? ""}`));
        if (add.length) await tx.insert(workTitles).values(add.map((t) => ({ workId, title: t.title, language: t.language ?? null })));
      }

      for (const e of w.externalIds) {
        const holder = owner.get(`${e.source}\u0000${e.id}`);
        if (holder && holder !== workId) {
          result.idConflicts.push({ source: e.source, id: e.id, work: w.key });
          continue;
        }
        if (!holder) {
          await tx.insert(externalIds).values({ workId, source: e.source, externalId: e.id }).onConflictDoNothing();
          owner.set(`${e.source}\u0000${e.id}`, workId);
        }
      }
      await recordSources("work", workId, w.provenance);
    }

    // Franchise membership. An existing link keeps its position (an editor may have set it).
    for (const fw of bundle.franchiseWorks) {
      const added = await tx
        .insert(franchiseWorks)
        .values({ franchiseId: franchiseIds.get(fw.franchise)!, workId: workIds.get(fw.work)!, position: fw.position })
        .onConflictDoNothing()
        .returning({ workId: franchiseWorks.workId });
      result.franchiseLinksAdded += added.length;
    }

    for (const r of bundle.relations) {
      const fromWorkId = workIds.get(r.from)!;
      const toWorkId = workIds.get(r.to)!;
      if (fromWorkId === toWorkId) continue;
      const added = await tx.insert(workRelations).values({ fromWorkId, toWorkId, kind: r.kind }).onConflictDoNothing().returning({ kind: workRelations.kind });
      result.relationsAdded += added.length;
    }

    // The worker rebuilds each franchise's release order from the release dates.
    for (const franchiseId of new Set(franchiseIds.values())) {
      await enqueue(tx, { type: "franchise.works_changed", payload: { franchiseId } });
    }

    await tx
      .update(catalogueRuns)
      .set({ status: "promoted", promotedAt: new Date(), result })
      .where(eq(catalogueRuns.runId, runId));
    return result;
  });
}

/** Stage and promote in one go (what `pnpm db:import` runs). */
export async function importCatalogue(db: Db, input: unknown): Promise<PromoteResult> {
  const bundle = await stageCatalogue(db, input);
  return promoteCatalogue(db, bundle.runId);
}
