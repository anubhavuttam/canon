import { and, asc, count, desc, eq, exists, inArray, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  MEDIA_TYPES,
  franchiseQuery,
  orderProgress,
  pickOrder,
  type FranchiseDetail,
  type FranchiseSummary,
  type MediaType,
  type OrderStepDto,
} from "@canon/core";
import {
  franchiseFollows,
  franchises,
  franchiseWorks,
  listItems,
  lists,
  logEvents,
  placeVagueDates,
  userEntries,
  users,
  viewingOrders,
  workRelations,
  works,
  type Db,
} from "@canon/db";
import { loadSteps, toEntryDto, toOrderSummary, toUserSummary, toWorkSummary } from "../mappers";

export const franchiseRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      "/franchises",
      { schema: { querystring: z.object({ medium: z.enum(MEDIA_TYPES).optional() }) } },
      async (req): Promise<FranchiseSummary[]> => {
        const medium = req.query.medium;
        return db
          .select({
            id: franchises.id,
            slug: franchises.slug,
            name: franchises.name,
            workCount: sql<number>`count(${franchiseWorks.workId})::int`,
          })
          .from(franchises)
          .leftJoin(franchiseWorks, eq(franchiseWorks.franchiseId, franchises.id))
          .where(
            medium
              ? exists(
                  db
                    .select({ one: sql`1` })
                    .from(franchiseWorks)
                    .innerJoin(works, eq(works.id, franchiseWorks.workId))
                    .where(and(eq(franchiseWorks.franchiseId, franchises.id), eq(works.type, medium))),
                )
              : undefined,
          )
          .groupBy(franchises.id)
          .orderBy(asc(franchises.name))
          .limit(100);
      },
    );

    app.get(
      "/franchises/:slug",
      { schema: { params: z.object({ slug: z.string().min(1) }), querystring: franchiseQuery } },
      async (req, reply): Promise<FranchiseDetail | undefined> => {
        const [franchise] = await db.select().from(franchises).where(eq(franchises.slug, req.params.slug)).limit(1);
        if (!franchise) {
          await reply.code(404).send({ error: "Franchise not found" });
          return;
        }

        const [workRows, publishedOrders, follow, me] = await Promise.all([
          db
            .select({ work: works })
            .from(franchiseWorks)
            .innerJoin(works, eq(works.id, franchiseWorks.workId))
            .where(eq(franchiseWorks.franchiseId, franchise.id))
            .orderBy(sql`${works.releaseDate} asc nulls last`, asc(franchiseWorks.position), asc(works.title)),
          db
            .select()
            .from(viewingOrders)
            .where(and(eq(viewingOrders.franchiseId, franchise.id), eq(viewingOrders.status, "published")))
            .orderBy(asc(viewingOrders.kind)),
          req.userId
            ? db
                .select({ preferredOrder: franchiseFollows.preferredOrder })
                .from(franchiseFollows)
                .where(and(eq(franchiseFollows.userId, req.userId), eq(franchiseFollows.franchiseId, franchise.id)))
                .limit(1)
                .then((r) => r[0] ?? null)
            : null,
          req.userId
            ? db
                .select({ spoilerSafe: users.spoilerSafe })
                .from(users)
                .where(eq(users.id, req.userId))
                .limit(1)
                .then((r) => r[0] ?? null)
            : null,
        ]);
        const workIds = workRows.map((r) => r.work.id);
        const workById = new Map(workRows.map((r) => [r.work.id, r.work]));

        const kind = pickOrder(
          publishedOrders.map((o) => o.kind),
          req.query.order,
          follow?.preferredOrder,
        );
        const order = publishedOrders.find((o) => o.kind === kind) ?? null;
        const none = <T>(): Promise<T[]> => Promise.resolve([]);
        const allReviews = req.query.reviews === "all";

        const [relations, myEntries, stepsByOrder, reviewRows, reviewTotal, firstLogs, listRows] = await Promise.all([
          workIds.length
            ? db
                .select()
                .from(workRelations)
                .where(and(inArray(workRelations.fromWorkId, workIds), inArray(workRelations.toWorkId, workIds)))
                .orderBy(asc(workRelations.fromWorkId), asc(workRelations.toWorkId), asc(workRelations.kind))
            : none<typeof workRelations.$inferSelect>(),
          req.userId && workIds.length
            ? db
                .select()
                .from(userEntries)
                .where(and(eq(userEntries.userId, req.userId), inArray(userEntries.workId, workIds)))
            : none<typeof userEntries.$inferSelect>(),
          loadSteps(db, order ? [order.id] : []),
          workIds.length
            ? db
                .select({ ev: logEvents, user: users })
                .from(logEvents)
                .innerJoin(users, eq(users.id, logEvents.userId))
                .where(and(inArray(logEvents.workId, workIds), isNotNull(logEvents.review), eq(logEvents.shared, true)))
                .orderBy(desc(logEvents.createdAt))
                .limit(allReviews ? 100 : 4)
            : none<{ ev: typeof logEvents.$inferSelect; user: typeof users.$inferSelect }>(),
          workIds.length
            ? db
                .select({ n: count() })
                .from(logEvents)
                .where(and(inArray(logEvents.workId, workIds), isNotNull(logEvents.review), eq(logEvents.shared, true)))
                .then((r) => r[0]?.n ?? 0)
            : 0,
          // Where fans started: each person's first log in this franchise.
          workIds.length
            ? db
                .selectDistinctOn([logEvents.userId], { userId: logEvents.userId, workId: logEvents.workId })
                .from(logEvents)
                .where(and(inArray(logEvents.workId, workIds), eq(logEvents.shared, true)))
                .orderBy(logEvents.userId, asc(logEvents.loggedOn), asc(logEvents.createdAt))
            : none<{ userId: string; workId: string }>(),
          workIds.length
            ? db
                .select({
                  id: lists.id,
                  title: lists.title,
                  owner: users.username,
                  itemCount: sql<number>`(select count(*)::int from ${listItems} li where li.list_id = ${lists.id})`,
                })
                .from(lists)
                .innerJoin(users, eq(users.id, lists.userId))
                .where(
                  exists(
                    db
                      .select({ one: sql`1` })
                      .from(listItems)
                      .where(and(eq(listItems.listId, lists.id), inArray(listItems.workId, workIds))),
                  ),
                )
                .orderBy(desc(lists.createdAt))
                .limit(5)
            : none<{ id: string; title: string; owner: string; itemCount: number }>(),
        ]);

        // The same order as the stored release order (rebuildReleaseOrder), also when none is published.
        const worksInOrder = placeVagueDates(
          workRows.map(({ work }) => ({ work, workId: work.id, releaseDate: work.releaseDate, releaseDatePrecision: work.releaseDatePrecision })),
          relations,
        );

        const steps = order ? (stepsByOrder.get(order.id) ?? []) : [];
        const progress = orderProgress(
          steps.map((s) => s.work),
          myEntries,
        );

        const years = workRows.map((r) => r.work.releaseYear).filter((y): y is number => y != null);
        const media: MediaType[] = [...new Set(workRows.map((r) => r.work.type))];
        const ratingSum = workRows.reduce((s, r) => s + r.work.ratingSum, 0);
        const ratingCount = workRows.reduce((s, r) => s + r.work.ratingCount, 0);
        const myRatings = myEntries.map((e) => e.rating).filter((r): r is number => r != null);

        const startCounts = new Map<string, number>();
        for (const f of firstLogs) startCounts.set(f.workId, (startCounts.get(f.workId) ?? 0) + 1);
        const fansStarted = [...startCounts.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([workId, n]) => ({
            work: toWorkSummary(workById.get(workId)!),
            percent: Math.round((n / firstLogs.length) * 100),
          }));

        return {
          id: franchise.id,
          slug: franchise.slug,
          name: franchise.name,
          description: franchise.description,
          works: worksInOrder.map((r) => toWorkSummary(r.work)),
          relations,
          myEntries: myEntries.map(toEntryDto),
          orders: publishedOrders.map(toOrderSummary),
          order: order
            ? {
                ...toOrderSummary(order),
                steps: steps.map(
                  (s, i): OrderStepDto => ({
                    position: s.step.position,
                    work: { ...toWorkSummary(s.work), synopsis: s.work.synopsis },
                    note: s.step.note,
                    noteSpoiler: s.step.noteSpoiler,
                    placedBy: s.step.placedBy,
                    state: progress.states[i] ?? "not_started",
                  }),
                ),
                progress: { done: progress.done, total: progress.total, nextIndex: progress.nextIndex },
              }
            : null,
          following: follow ? { preferredOrder: follow.preferredOrder } : null,
          spoilerSafe: me?.spoilerSafe ?? true,

          tagline: franchise.tagline,
          createdBy: franchise.createdBy,
          highlights: franchise.highlights,
          contentNotes: franchise.contentNotes,
          adaptationMap: franchise.adaptationMap ?? null,

          years: { first: years.length ? Math.min(...years) : null, last: years.length ? Math.max(...years) : null },
          media,
          communityAverage: ratingCount ? Math.round(ratingSum / ratingCount) : null,
          myAverageRating: myRatings.length ? Math.round(myRatings.reduce((a, b) => a + b, 0) / myRatings.length) : null,
          reviews: reviewRows.map(({ ev, user }) => {
            const w = workById.get(ev.workId)!;
            return {
              id: ev.id,
              user: toUserSummary(user),
              work: { id: w.id, slug: w.slug, title: w.title, type: w.type },
              text: ev.review!,
              rating: ev.rating,
              containsSpoilers: ev.containsSpoilers,
              loggedOn: ev.loggedOn,
            };
          }),
          reviewCount: reviewTotal,
          fansStarted,
          lists: listRows,
        };
      },
    );
  };
