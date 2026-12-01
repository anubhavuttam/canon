import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { searchQuery, type WorkDetail, type WorkSummary } from "@canon/core";
import { franchises, franchiseWorks, userEntries, workRelations, works, workTitles, type Db } from "@canon/db";
import { toEntryDto, toWorkSummary } from "../mappers";

export const workRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    // Postgres trigram search over main and alternate titles.
    // Move to Typesense/Meilisearch when you need typo tolerance at scale.
    app.get("/works/search", { schema: { querystring: searchQuery } }, async (req): Promise<WorkSummary[]> => {
      const { q, limit } = req.query;
      const pattern = `%${q.replace(/[%_]/g, (c) => `\\${c}`)}%`;
      const altMatches = db.select({ id: workTitles.workId }).from(workTitles).where(ilike(workTitles.title, pattern));
      const rows = await db
        .select()
        .from(works)
        .where(or(ilike(works.title, pattern), inArray(works.id, altMatches)))
        .orderBy(desc(sql`similarity(${works.title}, ${q})`), desc(works.ratingCount))
        .limit(limit);
      return rows.map(toWorkSummary);
    });

    app.get(
      "/works/:slug",
      { schema: { params: z.object({ slug: z.string().min(1) }) } },
      async (req, reply): Promise<WorkDetail | undefined> => {
        const [work] = await db.select().from(works).where(eq(works.slug, req.params.slug)).limit(1);
        if (!work) {
          await reply.code(404).send({ error: "Work not found" });
          return;
        }

        const [titles, outgoing, incoming, inFranchises, myEntry] = await Promise.all([
          db.select().from(workTitles).where(eq(workTitles.workId, work.id)),
          db
            .select({ rel: workRelations, other: works })
            .from(workRelations)
            .innerJoin(works, eq(works.id, workRelations.toWorkId))
            .where(eq(workRelations.fromWorkId, work.id)),
          db
            .select({ rel: workRelations, other: works })
            .from(workRelations)
            .innerJoin(works, eq(works.id, workRelations.fromWorkId))
            .where(eq(workRelations.toWorkId, work.id)),
          db
            .select({ slug: franchises.slug, name: franchises.name })
            .from(franchiseWorks)
            .innerJoin(franchises, eq(franchises.id, franchiseWorks.franchiseId))
            .where(eq(franchiseWorks.workId, work.id)),
          req.userId
            ? db
                .select()
                .from(userEntries)
                .where(and(eq(userEntries.userId, req.userId), eq(userEntries.workId, work.id)))
                .limit(1)
                .then((r) => r[0] ?? null)
            : null,
        ]);

        return {
          ...toWorkSummary(work),
          synopsis: work.synopsis,
          myEntry: myEntry ? toEntryDto(myEntry) : null,
          altTitles: titles.filter((t) => !t.isPrimary).map((t) => ({ title: t.title, language: t.language })),
          relations: [...outgoing, ...incoming].map(({ rel, other }) => ({ ...rel, otherWork: toWorkSummary(other) })),
          franchises: inFranchises,
        };
      },
    );
  };
