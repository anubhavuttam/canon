import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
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

/**
 * Processes up to `batch` pending events. SKIP LOCKED lets several workers
 * run side by side without handling the same event twice.
 * Types this version doesn't know are left pending: several versions of the code share the hosted
 * database, and the one that wrote the event can still handle it.
 * Returns how many events were processed.
 */
export async function processOutbox(db: Db, batch = 100): Promise<number> {
  return db.transaction(async (tx) => {
    const pending = await tx
      .select()
      .from(outboxEvents)
      .where(and(isNull(outboxEvents.processedAt), inArray(outboxEvents.type, Object.keys(HANDLED))))
      .orderBy(asc(outboxEvents.createdAt))
      .limit(batch)
      .for("update", { skipLocked: true });

    for (const row of pending) {
      const event = { type: row.type, payload: row.payload } as OutboxEvent;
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
      await tx.update(outboxEvents).set({ processedAt: new Date() }).where(eq(outboxEvents.id, row.id));
    }
    return pending.length;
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
