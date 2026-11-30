import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { FranchiseDetail, FranchiseSummary } from "@canon/core";
import { franchises, franchiseWorks, userEntries, workRelations, works, type Db } from "@canon/db";
import { toEntryDto, toWorkSummary } from "../mappers";

export const franchiseRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    app.get("/franchises", async (): Promise<FranchiseSummary[]> => {
      return db
        .select({
          id: franchises.id,
          slug: franchises.slug,
          name: franchises.name,
          workCount: sql<number>`count(${franchiseWorks.workId})::int`,
        })
        .from(franchises)
        .leftJoin(franchiseWorks, eq(franchiseWorks.franchiseId, franchises.id))
        .groupBy(franchises.id)
        .orderBy(asc(franchises.name))
        .limit(100);
    });

    app.get(
      "/franchises/:slug",
      { schema: { params: z.object({ slug: z.string().min(1) }) } },
      async (req, reply): Promise<FranchiseDetail | undefined> => {
        const [franchise] = await db.select().from(franchises).where(eq(franchises.slug, req.params.slug)).limit(1);
        if (!franchise) {
          await reply.code(404).send({ error: "Franchise not found" });
          return;
        }

        const rows = await db
          .select({ work: works })
          .from(franchiseWorks)
          .innerJoin(works, eq(works.id, franchiseWorks.workId))
          .where(eq(franchiseWorks.franchiseId, franchise.id))
          .orderBy(asc(works.releaseYear), asc(franchiseWorks.position));
        const workIds = rows.map((r) => r.work.id);

        const relations = workIds.length
          ? await db
              .select()
              .from(workRelations)
              .where(and(inArray(workRelations.fromWorkId, workIds), inArray(workRelations.toWorkId, workIds)))
          : [];

        const myEntries =
          req.userId && workIds.length
            ? await db
                .select()
                .from(userEntries)
                .where(and(eq(userEntries.userId, req.userId), inArray(userEntries.workId, workIds)))
            : [];

        return {
          id: franchise.id,
          slug: franchise.slug,
          name: franchise.name,
          description: franchise.description,
          works: rows.map((r) => toWorkSummary(r.work)),
          relations,
          myEntries: myEntries.map(toEntryDto),
        };
      },
    );
  };
