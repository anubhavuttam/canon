import { asc, eq, isNull, sql } from "drizzle-orm";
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

export async function enqueue(tx: Tx, event: OutboxEvent): Promise<void> {
  await tx.insert(outboxEvents).values({ type: event.type, payload: event.payload });
}

/**
 * Processes up to `batch` pending events. SKIP LOCKED lets several workers
 * run side by side without handling the same event twice.
 * Returns how many events were processed.
 */
export async function processOutbox(db: Db, batch = 100): Promise<number> {
  return db.transaction(async (tx) => {
    const pending = await tx
      .select()
      .from(outboxEvents)
      .where(isNull(outboxEvents.processedAt))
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
        default:
          console.warn(`outbox: unknown event type "${(row as { type: string }).type}", marking processed`);
      }
      await tx.update(outboxEvents).set({ processedAt: new Date() }).where(eq(outboxEvents.id, row.id));
    }
    return pending.length;
  });
}

/** Runs processOutbox every `intervalMs` until the returned stop() is called. */
export function startOutboxLoop(db: Db, intervalMs = 1000): () => void {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      while ((await processOutbox(db)) > 0) {
        // keep draining while there is work
      }
    } catch (err) {
      console.error("outbox: processing failed", err);
    } finally {
      running = false;
    }
  }, intervalMs);
  return () => clearInterval(timer);
}
