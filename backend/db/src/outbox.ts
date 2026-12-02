import { and, asc, eq, gt, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import type { Db, Tx } from "./client";
import { rebuildReleaseOrder } from "./orders";
import { outboxEvents, works } from "./schema";

// Event types written by the API. Add new ones here (feed fan-out, notifications, search indexing…).
export type OutboxEvent =
  | {
      type: "entry.rating_changed";
      payload: { workId: string; oldRating: number | null; newRating: number | null };
    }
  | {
      /** A franchise gained or lost works, or a work's release date / same-day position changed. */
      type: "franchise.works_changed";
      payload: { franchiseId: string };
    };

// Every type processOutbox handles. The compiler checks it against OutboxEvent.
const HANDLED: Record<OutboxEvent["type"], true> = { "entry.rating_changed": true, "franchise.works_changed": true };

export async function enqueue(tx: Tx, event: OutboxEvent): Promise<void> {
  await tx.insert(outboxEvents).values({ type: event.type, payload: event.payload });
}

/** After this many failures an event is set aside, until the daily job tries it again. */
export const MAX_ATTEMPTS = 10;

async function handle(tx: Tx, event: OutboxEvent): Promise<void> {
  switch (event.type) {
    case "entry.rating_changed": {
      const { workId, oldRating, newRating } = event.payload;
      const sumDelta = (newRating ?? 0) - (oldRating ?? 0);
      const countDelta = (newRating != null ? 1 : 0) - (oldRating != null ? 1 : 0);
      await tx
        .update(works)
        .set({
          ratingSum: sql`${works.ratingSum} + ${sumDelta}`,
          ratingCount: sql`${works.ratingCount} + ${countDelta}`,
        })
        .where(eq(works.id, workId));
      break;
    }
    case "franchise.works_changed":
      await rebuildReleaseOrder(tx, event.payload.franchiseId);
      break;
  }
}

/**
 * Processes up to `batch` pending events. SKIP LOCKED lets several workers
 * run side by side without handling the same event twice.
 * Types this version doesn't know are left pending: several versions of the code share the hosted
 * database, and the one that wrote the event can still handle it.
 * Each event runs in its own savepoint, so one that fails is undone and counted without stopping the others.
 * Returns how many events succeeded, so looping until 0 can't spin on an event that keeps failing.
 */
export async function processOutbox(db: Db, batch = 100): Promise<number> {
  return db.transaction(async (tx) => {
    const pending = await tx
      .select()
      .from(outboxEvents)
      .where(
        and(
          isNull(outboxEvents.processedAt),
          lt(outboxEvents.attempts, MAX_ATTEMPTS),
          inArray(outboxEvents.type, Object.keys(HANDLED)),
        ),
      )
      .orderBy(asc(outboxEvents.createdAt))
      .limit(batch)
      .for("update", { skipLocked: true });

    let succeeded = 0;
    for (const row of pending) {
      const done = eq(outboxEvents.id, row.id);
      try {
        await tx.transaction(async (savepoint) => {
          await handle(savepoint, { type: row.type, payload: row.payload } as OutboxEvent);
          await savepoint.update(outboxEvents).set({ processedAt: new Date() }).where(done);
        });
        succeeded++;
      } catch (err) {
        const attempts = row.attempts + 1;
        const message = err instanceof Error ? err.message : String(err);
        console.error(`outbox: event ${row.id} (${row.type}) failed, attempt ${attempts} of ${MAX_ATTEMPTS}:`, err);
        await tx.update(outboxEvents).set({ attempts, lastError: message.slice(0, 1000) }).where(done);
      }
    }
    return succeeded;
  });
}

/**
 * Processes everything pending. Routes call this after their own transaction commits, so ratings and
 * orders are up to date without a process that runs all the time (Vercel has none). Never throws: the
 * user's change is already saved, and the next write or the daily cron job picks up what's left.
 */
export async function drainOutbox(db: Db): Promise<number> {
  let total = 0;
  try {
    for (let n = await processOutbox(db); n > 0; n = await processOutbox(db)) total += n;
  } catch (err) {
    console.error("outbox: processing failed", err);
  }
  return total;
}

/**
 * The daily catch-up: gives events that were set aside another chance (a deploy may have fixed the
 * cause), processes everything, and reports how many are still failing.
 */
export async function retryOutbox(db: Db): Promise<{ processed: number; failing: number }> {
  await db
    .update(outboxEvents)
    .set({ attempts: 0 })
    .where(and(isNull(outboxEvents.processedAt), gte(outboxEvents.attempts, MAX_ATTEMPTS)));
  const processed = await drainOutbox(db);
  const failing = await db.$count(outboxEvents, and(isNull(outboxEvents.processedAt), gt(outboxEvents.attempts, 0)));
  return { processed, failing };
}

/** Runs processOutbox every `intervalMs` until the returned stop() is called. */
export function startOutboxLoop(db: Db, intervalMs = 1000): () => void {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    await drainOutbox(db);
    running = false;
  }, intervalMs);
  return () => clearInterval(timer);
}
