import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { upsertEntryInput, type UserEntryDto } from "@canon/core";
import { enqueue, logEvents, userEntries, works, type Db } from "@canon/db";
import { requireUser } from "../auth";
import { toEntryDto } from "../mappers";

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

    // Log / rate / update progress. One transaction writes the entry, a diary
    // event and an outbox event; averages and other side effects happen async.
    app.put(
      "/me/entries/:workId",
      { schema: { params: z.object({ workId: z.string().uuid() }), body: upsertEntryInput } },
      async (req, reply): Promise<UserEntryDto | undefined> => {
        const userId = requireUser(req, reply);
        if (!userId) return;
        const { workId } = req.params;
        const body = req.body;

        const [work] = await db.select({ id: works.id }).from(works).where(eq(works.id, workId)).limit(1);
        if (!work) {
          await reply.code(404).send({ error: "Work not found" });
          return;
        }

        const entry = await db.transaction(async (tx) => {
          const [existing] = await tx
            .select()
            .from(userEntries)
            .where(and(eq(userEntries.userId, userId), eq(userEntries.workId, workId)))
            .limit(1);

          const changes = {
            status: body.status,
            ...(body.rating !== undefined && { rating: body.rating }),
            ...(body.progress !== undefined && { progress: body.progress }),
            ...(body.startedAt !== undefined && { startedAt: body.startedAt }),
            ...(body.finishedAt !== undefined && { finishedAt: body.finishedAt }),
          };

          const [saved] = existing
            ? await tx
                .update(userEntries)
                .set({ ...changes, updatedAt: new Date() })
                .where(eq(userEntries.id, existing.id))
                .returning()
            : await tx
                .insert(userEntries)
                .values({ userId, workId, ...changes })
                .returning();

          await tx.insert(logEvents).values({
            entryId: saved!.id,
            userId,
            workId,
            rating: body.rating ?? null,
            review: body.review ?? null,
            containsSpoilers: body.containsSpoilers ?? false,
            isRewatch: body.isRewatch ?? false,
            progressDelta: saved!.progress - (existing?.progress ?? 0),
          });

          const oldRating = existing?.rating ?? null;
          if (body.rating !== undefined && body.rating !== oldRating) {
            await enqueue(tx, { type: "entry.rating_changed", payload: { workId, oldRating, newRating: body.rating } });
          }
          return saved!;
        });

        return toEntryDto(entry);
      },
    );
  };
