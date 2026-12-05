import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { normalizeEntry, updateLogInput, upsertEntryInput, type DiaryEntryDto, type UserEntryDto } from "@canon/core";
import { drainOutbox, enqueue, franchiseFollows, franchiseWorks, logEvents, userEntries, works, type Db } from "@canon/db";
import { requireUser } from "../auth";
import { diaryEntry, toEntryDto } from "../mappers";

const workIdParams = z.object({ workId: z.string().uuid() });
const logIdParams = z.object({ id: z.string().uuid() });

export const entryRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    app.get("/me/entries", async (req, reply): Promise<UserEntryDto[] | undefined> => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      const rows = await db
        .select()
        .from(userEntries)
        .where(eq(userEntries.userId, userId))
        .orderBy(desc(userEntries.updatedAt))
        .limit(500);
      return rows.map(toEntryDto);
    });

    // Log / rate / update progress (full or partial). One transaction writes the entry, a diary
    // event and an outbox event; rating averages and other side effects follow in their own transaction.
    app.put(
      "/me/entries/:workId",
      { schema: { params: workIdParams, body: upsertEntryInput } },
      async (req, reply): Promise<UserEntryDto | undefined> => {
        const userId = requireUser(req, reply);
        if (!userId) return;
        const { workId } = req.params;
        const body = req.body;

        const [work] = await db
          .select({ id: works.id, progressUnit: works.progressUnit, totalUnits: works.totalUnits })
          .from(works)
          .where(eq(works.id, workId))
          .limit(1);
        if (!work) {
          await reply.code(404).send({ error: "Work not found" });
          return;
        }
        // Reaching the total completes the work; "completed" fills the progress; over-counts are clamped.
        const { status, progress } = normalizeEntry(work, {
          status: body.status,
          progress: work.progressUnit === "none" ? undefined : body.progress,
        });

        const entry = await db.transaction(async (tx) => {
          // Lock the row so two quick edits can't both read the same old rating.
          const lockEntry = async () =>
            (
              await tx
                .select()
                .from(userEntries)
                .where(and(eq(userEntries.userId, userId), eq(userEntries.workId, workId)))
                .for("update")
                .limit(1)
            )[0];
          let existing = await lockEntry();
          // First log: claim the row. FOR UPDATE locks nothing when there is no row yet, so two
          // first logs at once (a double-click) would both insert; here the second waits for the
          // first to commit, then locks and updates its row like any later log.
          let created: typeof userEntries.$inferSelect | undefined;
          if (!existing) {
            [created] = await tx
              .insert(userEntries)
              .values({ userId, workId, status })
              .onConflictDoNothing({ target: [userEntries.userId, userEntries.workId] })
              .returning();
            if (!created) existing = await lockEntry();
          }

          const changes = {
            status,
            ...(body.rating !== undefined && { rating: body.rating }),
            ...(progress !== undefined && { progress }),
            ...(body.startedAt !== undefined && { startedAt: body.startedAt }),
            ...(body.finishedAt !== undefined && { finishedAt: body.finishedAt }),
            ...(body.platform !== undefined && { platform: body.platform }),
            // "100% complete" only makes sense on a completed entry.
            fullCompletion: status === "completed" ? (body.fullCompletion ?? existing?.fullCompletion ?? false) : false,
          };

          const [saved] = await tx
            .update(userEntries)
            .set({ ...changes, updatedAt: new Date() })
            .where(eq(userEntries.id, (existing ?? created)!.id))
            .returning();

          await tx.insert(logEvents).values({
            entryId: saved!.id,
            userId,
            workId,
            ...(body.loggedOn && { loggedOn: body.loggedOn }),
            rating: body.rating ?? null,
            review: body.review?.trim() ? body.review.trim() : null,
            containsSpoilers: body.containsSpoilers ?? false,
            isRewatch: body.isRewatch ?? false,
            progressDelta: saved!.progress - (existing?.progress ?? 0),
            status: saved!.status,
            progress: saved!.progress,
            platform: saved!.platform,
            shared: body.shared ?? true,
          });

          const oldRating = existing?.rating ?? null;
          if (body.rating !== undefined && body.rating !== oldRating) {
            await enqueue(tx, { type: "entry.rating_changed", payload: { workId, oldRating, newRating: body.rating } });
          }

          // The first log of a work follows its franchises, so they show up in Up next.
          if (!existing) {
            const inFranchises = await tx
              .select({ franchiseId: franchiseWorks.franchiseId })
              .from(franchiseWorks)
              .where(eq(franchiseWorks.workId, workId));
            if (inFranchises.length) {
              await tx
                .insert(franchiseFollows)
                .values(inFranchises.map((f) => ({ userId, franchiseId: f.franchiseId })))
                .onConflictDoNothing();
            }
          }
          return saved!;
        });
        await drainOutbox(db);

        return toEntryDto(entry);
      },
    );

    // Remove a work from the user's log entirely (entry + its diary events).
    app.delete("/me/entries/:workId", { schema: { params: workIdParams } }, async (req, reply) => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      const { workId } = req.params;
      const deleted = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(userEntries)
          .where(and(eq(userEntries.userId, userId), eq(userEntries.workId, workId)))
          .for("update")
          .limit(1);
        if (!existing) return false;
        await tx.delete(userEntries).where(eq(userEntries.id, existing.id));
        if (existing.rating != null) {
          await enqueue(tx, {
            type: "entry.rating_changed",
            payload: { workId, oldRating: existing.rating, newRating: null },
          });
        }
        return true;
      });
      if (!deleted) return reply.code(404).send({ error: "Not in your log" });
      await drainOutbox(db);
      return reply.code(204).send();
    });

    // Fix one diary entry: its date, review, rewatch flag or who sees it. The work's status,
    // progress and rating live on the entry and change through a new log instead.
    app.patch(
      "/me/logs/:id",
      { schema: { params: logIdParams, body: updateLogInput } },
      async (req, reply): Promise<DiaryEntryDto | undefined> => {
        const userId = requireUser(req, reply);
        if (!userId) return;
        const body = req.body;
        const review = body.review === undefined ? undefined : body.review?.trim() || null;
        const changes = {
          ...(body.loggedOn !== undefined && { loggedOn: body.loggedOn }),
          ...(review !== undefined && { review }),
          ...(body.containsSpoilers !== undefined && { containsSpoilers: body.containsSpoilers }),
          ...(body.isRewatch !== undefined && { isRewatch: body.isRewatch }),
          ...(body.shared !== undefined && { shared: body.shared }),
        };
        const mine = and(eq(logEvents.id, req.params.id), eq(logEvents.userId, userId));
        const [saved] = Object.keys(changes).length
          ? await db.update(logEvents).set(changes).where(mine).returning()
          : await db.select().from(logEvents).where(mine).limit(1);
        if (!saved) return reply.code(404).send({ error: "Not in your diary" });
        const [work] = await db.select().from(works).where(eq(works.id, saved.workId)).limit(1);
        return diaryEntry(saved, work!);
      },
    );

    // Delete one diary entry, with its likes and comments. The work stays in the log with its
    // status, progress and rating; "Remove from log" (above) is what takes it out.
    app.delete("/me/logs/:id", { schema: { params: logIdParams } }, async (req, reply) => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      const deleted = await db
        .delete(logEvents)
        .where(and(eq(logEvents.id, req.params.id), eq(logEvents.userId, userId)))
        .returning({ id: logEvents.id });
      if (!deleted.length) return reply.code(404).send({ error: "Not in your diary" });
      return reply.code(204).send();
    });
  };
