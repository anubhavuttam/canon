import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { DatePrecision, OrderStatus, RelationKind } from "@canon/core";
import type { Db, Tx } from "./client";
import { franchiseWorks, viewingOrderRevisions, viewingOrders, viewingOrderSteps, workRelations, works } from "./schema";

type Executor = Db | Tx;

export interface StepInput {
  workId: string;
  note?: string | null;
  noteSpoiler?: boolean;
  placedBy: string;
}

/** What a revision stores: enough to restore the order exactly. */
export interface OrderSnapshot {
  status: OrderStatus;
  steps: { workId: string; note: string | null; noteSpoiler: boolean; placedBy: string }[];
}

interface DatedWork {
  workId: string;
  releaseDate: string | null;
  releaseDatePrecision: DatePrecision | null;
}

// "A is a … of B" means A came out after B. (A prequel is about the story, so it says nothing here.)
const CAME_AFTER: readonly RelationKind[] = ["sequel", "adaptation", "remake"];

/**
 * Places works whose date is only known to the year or month. They are stored as that period's first
 * day, which would put a sequel from "2006" before a first film from June 2006. Such a work is moved
 * after the works it follows, adapts or remakes, but never out of its own year or month.
 * Works with an exact date or none stay where they are. `rows` must already be in date order.
 */
export function placeVagueDates<T extends DatedWork>(
  rows: T[],
  relations: { fromWorkId: string; toWorkId: string; kind: RelationKind }[],
): T[] {
  const byId = new Map(rows.map((r) => [r.workId, r]));
  const earlier = new Map<string, string[]>();
  for (const r of relations) {
    if (!CAME_AFTER.includes(r.kind) || !byId.has(r.toWorkId)) continue;
    earlier.set(r.fromWorkId, [...(earlier.get(r.fromWorkId) ?? []), r.toWorkId]);
  }

  // `date` is where a work sorts; `after` puts it behind the work that gave it that date.
  const places = new Map<string, { date: string; after: number }>();
  const place = (row: T): { date: string; after: number } => {
    const known = places.get(row.workId);
    if (known) return known;
    const own = { date: row.releaseDate ?? "9999-12-31", after: 0 };
    places.set(row.workId, own); // also ends the recursion if relations form a loop
    const end =
      row.releaseDate && row.releaseDatePrecision === "year"
        ? `${row.releaseDate.slice(0, 4)}-12-31`
        : row.releaseDate && row.releaseDatePrecision === "month"
          ? `${row.releaseDate.slice(0, 7)}-31`
          : null;
    if (!end) return own;
    for (const id of earlier.get(row.workId) ?? []) {
      const other = place(byId.get(id)!);
      if (other.date > end || other.date < own.date) continue;
      own.after = other.date > own.date ? other.after + 1 : Math.max(own.after, other.after + 1);
      own.date = other.date;
    }
    return own;
  };
  for (const row of rows) place(row);

  // The sort is stable, so everything else keeps its order.
  return [...rows].sort((a, b) => {
    const [x, y] = [place(a), place(b)];
    return x.date < y.date ? -1 : x.date > y.date ? 1 : x.after - y.after;
  });
}

/**
 * Regenerates a franchise's release order from release dates.
 * Ties (same day, or no date) fall back to the editor-set franchise position, then title.
 * Dates known only to the year or month also use the works' relations (placeVagueDates).
 * Runs in the worker on `franchise.works_changed`; always published.
 */
export async function rebuildReleaseOrder(tx: Executor, franchiseId: string): Promise<void> {
  const dated = await tx
    .select({ workId: works.id, releaseDate: works.releaseDate, releaseDatePrecision: works.releaseDatePrecision })
    .from(franchiseWorks)
    .innerJoin(works, eq(works.id, franchiseWorks.workId))
    .where(eq(franchiseWorks.franchiseId, franchiseId))
    .orderBy(sql`${works.releaseDate} asc nulls last`, asc(franchiseWorks.position), asc(works.title));
  const ids = dated.map((r) => r.workId);
  const relations = ids.length
    ? await tx
        .select()
        .from(workRelations)
        .where(and(inArray(workRelations.fromWorkId, ids), inArray(workRelations.toWorkId, ids)))
        .orderBy(asc(workRelations.fromWorkId), asc(workRelations.toWorkId), asc(workRelations.kind))
    : [];
  const rows = placeVagueDates(dated, relations);

  const [order] = await tx
    .insert(viewingOrders)
    .values({
      franchiseId,
      slug: "release",
      kind: "release",
      status: "published",
      title: "Release order",
      source: "Release dates (first release anywhere)",
      publishedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [viewingOrders.franchiseId, viewingOrders.slug],
      set: { updatedAt: new Date() },
    })
    .returning({ id: viewingOrders.id });

  await tx.delete(viewingOrderSteps).where(eq(viewingOrderSteps.orderId, order!.id));
  if (rows.length) {
    await tx.insert(viewingOrderSteps).values(
      rows.map((r, i) => ({ orderId: order!.id, position: i, workId: r.workId, placedBy: "release_date" })),
    );
  }
}

export async function snapshotOrder(tx: Executor, orderId: string): Promise<OrderSnapshot> {
  const [order] = await tx.select().from(viewingOrders).where(eq(viewingOrders.id, orderId)).limit(1);
  const steps = await tx
    .select()
    .from(viewingOrderSteps)
    .where(eq(viewingOrderSteps.orderId, orderId))
    .orderBy(asc(viewingOrderSteps.position));
  return {
    status: order!.status,
    steps: steps.map((s) => ({ workId: s.workId, note: s.note, noteSpoiler: s.noteSpoiler, placedBy: s.placedBy })),
  };
}

/**
 * The one way editors change an order: optionally replace its steps and/or status, bump the
 * revision and save a full snapshot, so every edit can be rolled back.
 */
export async function saveOrderRevision(
  tx: Tx,
  orderId: string,
  change: { steps?: StepInput[]; status?: OrderStatus },
  authorId: string | null,
  summary: string,
): Promise<number> {
  const [order] = await tx
    .select()
    .from(viewingOrders)
    .where(eq(viewingOrders.id, orderId))
    .for("update")
    .limit(1);
  if (!order) throw new Error(`Order ${orderId} not found`);

  if (change.steps) {
    await tx.delete(viewingOrderSteps).where(eq(viewingOrderSteps.orderId, orderId));
    if (change.steps.length) {
      await tx.insert(viewingOrderSteps).values(
        change.steps.map((s, i) => ({
          orderId,
          position: i,
          workId: s.workId,
          note: s.note ?? null,
          noteSpoiler: s.noteSpoiler ?? false,
          placedBy: s.placedBy,
        })),
      );
    }
  }

  const revision = order.revision + 1;
  const status = change.status ?? order.status;
  await tx
    .update(viewingOrders)
    .set({
      status,
      revision,
      updatedAt: new Date(),
      ...(status === "published" && order.status !== "published" && { publishedAt: new Date() }),
    })
    .where(eq(viewingOrders.id, orderId));

  await tx.insert(viewingOrderRevisions).values({
    orderId,
    revision,
    snapshot: await snapshotOrder(tx, orderId),
    authorId,
    summary,
  });
  return revision;
}

/** Restores the steps and status saved in an earlier revision, as a new revision. */
export async function rollbackOrder(tx: Tx, orderId: string, toRevision: number, authorId: string | null) {
  const [rev] = await tx
    .select()
    .from(viewingOrderRevisions)
    .where(and(eq(viewingOrderRevisions.orderId, orderId), eq(viewingOrderRevisions.revision, toRevision)))
    .limit(1);
  if (!rev) return null;
  const snap = rev.snapshot as OrderSnapshot;
  return saveOrderRevision(tx, orderId, { steps: snap.steps, status: snap.status }, authorId, `Rolled back to revision ${toRevision}`);
}

/** Creates an order with its first revision (used by the pipeline and seed for chronological drafts). */
export async function createOrder(
  tx: Tx,
  input: {
    franchiseId: string;
    kind: "chronological";
    title: string;
    source: string;
    sourceUrl?: string | null;
    steps: StepInput[];
  },
  authorId: string | null = null,
): Promise<string> {
  const [order] = await tx
    .insert(viewingOrders)
    .values({
      franchiseId: input.franchiseId,
      slug: input.kind,
      kind: input.kind,
      status: "draft",
      title: input.title,
      source: input.source,
      sourceUrl: input.sourceUrl ?? null,
      revision: 0,
    })
    .returning({ id: viewingOrders.id });
  await saveOrderRevision(tx, order!.id, { steps: input.steps }, authorId, "Draft created");
  return order!.id;
}
