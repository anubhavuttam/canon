import { and, asc, desc, eq, exists, ilike, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { peopleQuery, searchAllQuery, type ListDto, type MediaType, type SearchResults, type UserSummary } from "@canon/core";
import { follows, franchises, franchiseWorks, listItems, lists, users, works, workTitles, type Db } from "@canon/db";
import { toUserSummary, toWorkSummary } from "../mappers";

const escapeLikeText = (q: string) => q.replace(/[%_\\]/g, (c) => `\\${c}`);
const escapeLike = (q: string) => `%${escapeLikeText(q)}%`;

export const searchRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    // One box across works (English, native and alternate titles), franchises and people.
    app.get("/search", { schema: { querystring: searchAllQuery } }, async (req): Promise<SearchResults> => {
      const { q, medium, limit } = req.query;
      const pattern = escapeLike(q);
      const altMatches = db.select({ id: workTitles.workId }).from(workTitles).where(ilike(workTitles.title, pattern));

      const [workRows, franchiseRows, peopleRows] = await Promise.all([
        db
          .select()
          .from(works)
          .where(and(or(ilike(works.title, pattern), inArray(works.id, altMatches)), medium ? eq(works.type, medium) : undefined))
          .orderBy(desc(sql`similarity(${works.title}, ${q})`), desc(works.ratingCount))
          .limit(limit),
        db
          .select({ f: franchises, workCount: sql<number>`(select count(*)::int from ${franchiseWorks} fw where fw.franchise_id = ${franchises.id})` })
          .from(franchises)
          .where(
            and(
              or(
                ilike(franchises.name, pattern),
                // A franchise also matches through its works' titles (進撃の巨人 → Attack on Titan).
                exists(
                  db
                    .select({ one: sql`1` })
                    .from(franchiseWorks)
                    .where(and(eq(franchiseWorks.franchiseId, franchises.id), inArray(franchiseWorks.workId, altMatches))),
                ),
              ),
              medium
                ? exists(
                    db
                      .select({ one: sql`1` })
                      .from(franchiseWorks)
                      .innerJoin(works, eq(works.id, franchiseWorks.workId))
                      .where(and(eq(franchiseWorks.franchiseId, franchises.id), eq(works.type, medium))),
                  )
                : undefined,
            ),
          )
          .orderBy(asc(franchises.name))
          .limit(limit),
        medium
          ? Promise.resolve([] as (typeof users.$inferSelect)[])
          : db
              .select()
              .from(users)
              .where(or(ilike(users.username, pattern), ilike(users.displayName, pattern)))
              .orderBy(asc(users.username))
              .limit(limit),
      ]);

      const fIds = franchiseRows.map((r) => r.f.id);
      const mediaRows = fIds.length
        ? await db
            .selectDistinct({ franchiseId: franchiseWorks.franchiseId, type: works.type })
            .from(franchiseWorks)
            .innerJoin(works, eq(works.id, franchiseWorks.workId))
            .where(inArray(franchiseWorks.franchiseId, fIds))
        : [];

      return {
        franchises: franchiseRows.map(({ f, workCount }) => ({
          id: f.id,
          slug: f.slug,
          name: f.name,
          workCount,
          media: mediaRows.filter((m) => m.franchiseId === f.id).map((m) => m.type as MediaType),
        })),
        works: workRows.map(toWorkSummary),
        people: peopleRows.map(toUserSummary),
      };
    });

    // Find people by username or display name: the exact username first, then names that start
    // with the query, then any other match, alphabetically within each group.
    app.get(
      "/people",
      { schema: { querystring: peopleQuery } },
      async (req): Promise<(UserSummary & { followedByMe: boolean })[]> => {
        const { q, limit } = req.query;
        const contains = escapeLike(q);
        const startsWith = `${escapeLikeText(q)}%`;
        const rows = await db
          .select()
          .from(users)
          .where(or(ilike(users.username, contains), ilike(users.displayName, contains)))
          .orderBy(
            sql`case
              when lower(${users.username}) = lower(${q}) then 0
              when ${users.username} ilike ${startsWith} or ${users.displayName} ilike ${startsWith} then 1
              else 2
            end`,
            asc(users.username),
          )
          .limit(limit);
        const ids = rows.map((u) => u.id);
        const viewerId = req.userId;
        const mine =
          viewerId && ids.length
            ? await db
                .select({ id: follows.followeeId })
                .from(follows)
                .where(and(eq(follows.followerId, viewerId), inArray(follows.followeeId, ids)))
            : [];
        const followed = new Set(mine.map((m) => m.id));
        return rows.map((u) => ({ ...toUserSummary(u), followedByMe: followed.has(u.id) }));
      },
    );

    app.get("/lists/:id", { schema: { params: z.object({ id: z.string().uuid() }) } }, async (req, reply): Promise<ListDto | undefined> => {
      const [row] = await db
        .select({ list: lists, owner: users })
        .from(lists)
        .innerJoin(users, eq(users.id, lists.userId))
        .where(eq(lists.id, req.params.id))
        .limit(1);
      if (!row) return reply.code(404).send({ error: "List not found" });
      const items = await db
        .select({ work: works })
        .from(listItems)
        .innerJoin(works, eq(works.id, listItems.workId))
        .where(eq(listItems.listId, row.list.id))
        .orderBy(asc(listItems.position));
      return {
        id: row.list.id,
        title: row.list.title,
        description: row.list.description,
        owner: toUserSummary(row.owner),
        createdAt: row.list.createdAt.toISOString(),
        works: items.map((i) => toWorkSummary(i.work)),
      };
    });
  };
