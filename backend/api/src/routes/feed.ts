import { and, asc, count, desc, eq, exists, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  MEDIA_LABELS,
  commentInput,
  describeUnits,
  feedQuery,
  type CommentDto,
  type FeedItem,
  type FeedPage,
} from "@canon/core";
import {
  follows,
  franchises,
  franchiseWorks,
  listItems,
  lists,
  logComments,
  logEvents,
  logLikes,
  userEntries,
  users,
  workRelations,
  works,
  type Db,
} from "@canon/db";
import { requireUser } from "../auth";
import { describeLog, describeProgress, feedAction, toUserSummary, toWorkSummary } from "../mappers";

const idParams = z.object({ id: z.string().uuid() });
const VERSION_KINDS = ["adaptation", "remake", "alternative"] as const;

// Feed paging uses (created_at, id) as the key, so rows sharing a timestamp are never skipped.
// created_at is carried as whole microseconds since the epoch (Postgres' own precision) because a
// JS Date keeps only milliseconds and would land between rows.
type TimestampCol = typeof logEvents.createdAt | typeof lists.createdAt;
type IdCol = typeof logEvents.id | typeof lists.id;
const micros = (col: TimestampCol) => sql<string>`(extract(epoch from ${col}) * 1000000)::bigint::text`;
const olderThan = (at: TimestampCol, id: IdCol, cursor: { micros: string; id: string }) =>
  sql`(${at}, ${id}) < ('epoch'::timestamptz + ${cursor.micros}::bigint * interval '1 microsecond', ${cursor.id}::uuid)`;
/** Newest first by (created_at, id), matching Postgres' order (uuids compare like their lowercase text). */
const newestFirst = (a: { micros: string; id: string }, b: { micros: string; id: string }) => {
  const d = BigInt(b.micros) - BigInt(a.micros);
  if (d !== 0n) return d > 0n ? 1 : -1;
  return a.id === b.id ? 0 : a.id < b.id ? 1 : -1;
};

export const feedRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    // Fan-out on read, newest first, paged: what the people you follow logged ("following"), or
    // your own activity ("mine"). At large scale, switch to precomputed per-user timelines written
    // by the outbox worker.
    app.get("/feed", { schema: { querystring: feedQuery } }, async (req, reply): Promise<FeedPage | undefined> => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      const { scope, medium, before, limit } = req.query;
      const cursor = before ? { micros: before.split("_")[0]!, id: before.split("_")[1]!.toLowerCase() } : undefined;
      const followees = db.select({ id: follows.followeeId }).from(follows).where(eq(follows.followerId, userId));
      const fromCircle = (col: typeof logEvents.userId | typeof lists.userId) =>
        scope === "mine" ? eq(col, userId) : inArray(col, followees);

      const [logRows, listRows] = await Promise.all([
        db
          .select({ ev: logEvents, user: users, work: works, micros: micros(logEvents.createdAt) })
          .from(logEvents)
          .innerJoin(users, eq(users.id, logEvents.userId))
          .innerJoin(works, eq(works.id, logEvents.workId))
          .where(
            and(
              fromCircle(logEvents.userId),
              // Private diary entries are only ever shown to their author.
              or(eq(logEvents.shared, true), eq(logEvents.userId, userId)),
              medium ? eq(works.type, medium) : undefined,
              cursor ? olderThan(logEvents.createdAt, logEvents.id, cursor) : undefined,
            ),
          )
          .orderBy(desc(logEvents.createdAt), desc(logEvents.id))
          .limit(limit + 1),
        db
          .select({ list: lists, user: users, micros: micros(lists.createdAt) })
          .from(lists)
          .innerJoin(users, eq(users.id, lists.userId))
          .where(
            and(
              fromCircle(lists.userId),
              cursor ? olderThan(lists.createdAt, lists.id, cursor) : undefined,
              medium
                ? exists(
                    db
                      .select({ one: sql`1` })
                      .from(listItems)
                      .innerJoin(works, eq(works.id, listItems.workId))
                      .where(and(eq(listItems.listId, lists.id), eq(works.type, medium))),
                  )
                : undefined,
            ),
          )
          .orderBy(desc(lists.createdAt), desc(lists.id))
          .limit(limit + 1),
      ]);

      type Raw = { micros: string; id: string; log?: (typeof logRows)[number]; list?: (typeof listRows)[number] };
      const merged: Raw[] = [
        ...logRows.map((r) => ({ micros: r.micros, id: r.ev.id, log: r })),
        ...listRows.map((r) => ({ micros: r.micros, id: r.list.id, list: r })),
      ].sort(newestFirst);
      const page = merged.slice(0, limit);
      const hasMore = merged.length > limit;

      const eventIds = page.flatMap((p) => (p.log ? [p.log.ev.id] : []));
      const listIds = page.flatMap((p) => (p.list ? [p.list.list.id] : []));
      const workIds = [...new Set(page.flatMap((p) => (p.log ? [p.log.work.id] : [])))];

      const [likeCounts, myLikes, commentCounts, listWorks, workFranchises, versionLinks] = await Promise.all([
        eventIds.length
          ? db
              .select({ id: logLikes.logEventId, n: count() })
              .from(logLikes)
              .where(inArray(logLikes.logEventId, eventIds))
              .groupBy(logLikes.logEventId)
          : [],
        eventIds.length
          ? db
              .select({ id: logLikes.logEventId })
              .from(logLikes)
              .where(and(inArray(logLikes.logEventId, eventIds), eq(logLikes.userId, userId)))
          : [],
        eventIds.length
          ? db
              .select({ id: logComments.logEventId, n: count() })
              .from(logComments)
              .where(inArray(logComments.logEventId, eventIds))
              .groupBy(logComments.logEventId)
          : [],
        listIds.length
          ? db
              .select({ listId: listItems.listId, work: works })
              .from(listItems)
              .innerJoin(works, eq(works.id, listItems.workId))
              .where(inArray(listItems.listId, listIds))
              .orderBy(asc(listItems.position))
          : [],
        workIds.length
          ? db
              .select({ workId: franchiseWorks.workId, slug: franchises.slug, name: franchises.name })
              .from(franchiseWorks)
              .innerJoin(franchises, eq(franchises.id, franchiseWorks.franchiseId))
              .where(inArray(franchiseWorks.workId, workIds))
          : [],
        // Other versions of the same story (for "finished the anime, jumped to the manga").
        workIds.length
          ? db
              .select({ rel: workRelations })
              .from(workRelations)
              .where(
                and(
                  or(inArray(workRelations.fromWorkId, workIds), inArray(workRelations.toWorkId, workIds)),
                  inArray(workRelations.kind, [...VERSION_KINDS]),
                ),
              )
          : [],
      ]);

      const likes = new Map(likeCounts.map((l) => [l.id, l.n]));
      const liked = new Set(myLikes.map((l) => l.id));
      const comments = new Map(commentCounts.map((c) => [c.id, c.n]));
      const franchiseOf = new Map(workFranchises.map((f) => [f.workId, f]));

      // Jumps: the first log of a work by someone who already finished another version of it.
      const jumpCandidates = page.flatMap((p) => (p.log && p.log.ev.progressDelta >= 0 ? [p.log] : []));
      const otherIds = new Set<string>();
      for (const { rel } of versionLinks) {
        otherIds.add(rel.fromWorkId);
        otherIds.add(rel.toWorkId);
      }
      const finished = jumpCandidates.length && otherIds.size
        ? await db
            .select({ entry: userEntries, work: works })
            .from(userEntries)
            .innerJoin(works, eq(works.id, userEntries.workId))
            .where(
              and(
                inArray(userEntries.userId, [...new Set(jumpCandidates.map((c) => c.ev.userId))]),
                inArray(userEntries.workId, [...otherIds]),
                eq(userEntries.status, "completed"),
              ),
            )
        : [];
      const firstLogIds = new Set(
        jumpCandidates.length
          ? (
              await db
                .selectDistinctOn([logEvents.entryId], { id: logEvents.id })
                .from(logEvents)
                .where(inArray(logEvents.entryId, jumpCandidates.map((c) => c.ev.entryId)))
                .orderBy(logEvents.entryId, asc(logEvents.createdAt))
            ).map((r) => r.id)
          : [],
      );

      const items: FeedItem[] = page.map((p): FeedItem => {
        if (p.list) {
          const ws = listWorks.filter((lw) => lw.listId === p.list!.list.id).map((lw) => lw.work);
          return {
            id: p.list.list.id,
            kind: "list",
            user: toUserSummary(p.list.user),
            createdAt: p.list.list.createdAt.toISOString(),
            medium: ws[0]?.type ?? "game",
            action: "made a list",
            target: p.list.list.title,
            targetHref: `/lists/${p.list.list.id}`,
            work: null,
            detail: null,
            rating: null,
            review: null,
            containsSpoilers: false,
            jump: null,
            list: {
              id: p.list.list.id,
              title: p.list.list.title,
              description: p.list.list.description,
              itemCount: ws.length,
              works: ws.slice(0, 4).map(toWorkSummary),
            },
            likes: 0,
            likedByMe: false,
            comments: 0,
          };
        }
        const { ev, user, work } = p.log!;
        const facts = {
          status: ev.status,
          progress: ev.progress,
          progressDelta: ev.progressDelta,
          isRewatch: ev.isRewatch,
          platform: ev.platform,
          review: ev.review,
          rating: ev.rating,
        };
        const fr = franchiseOf.get(work.id);
        const targetHref = fr ? `/franchise/${fr.slug}?log=${work.slug}` : `/search?q=${encodeURIComponent(work.title)}`;

        // Did they finish another version of this story before starting this one?
        let jump: FeedItem["jump"] = null;
        if (firstLogIds.has(ev.id) && fr && !ev.review) {
          const linked = versionLinks
            .map(({ rel }) => (rel.fromWorkId === work.id ? rel.toWorkId : rel.toWorkId === work.id ? rel.fromWorkId : null))
            .filter((id): id is string => id != null);
          // The version they finished most recently.
          const done = finished
            .filter((f) => f.entry.userId === ev.userId && linked.includes(f.work.id) && f.work.type !== work.type)
            .sort((a, b) => b.entry.updatedAt.getTime() - a.entry.updatedAt.getTime())[0];
          if (done) {
            jump = {
              from: {
                work: toWorkSummary(done.work),
                note: ["Finished", describeUnits(done.work.progressUnit, done.work.totalUnits)].filter(Boolean).join(" · "),
              },
              // Where they picked up, e.g. "Chapter 91", rather than a range from chapter 1.
              to: {
                work: toWorkSummary(work),
                note:
                  work.progressUnit !== "none" && work.progressUnit !== "hour" && (ev.progress ?? 0) > 0
                    ? `${work.progressUnit.charAt(0).toUpperCase()}${work.progressUnit.slice(1)} ${ev.progress}`
                    : describeProgress(work, facts),
              },
              franchiseSlug: fr.slug,
            };
          }
        }

        return {
          id: ev.id,
          kind: jump ? "jump" : "log",
          user: toUserSummary(user),
          createdAt: ev.createdAt.toISOString(),
          medium: work.type,
          action: jump
            ? `finished the ${MEDIA_LABELS[jump.from.work.type].toLowerCase()} and jumped to the ${MEDIA_LABELS[work.type].toLowerCase()} for`
            : feedAction(work, facts),
          target: jump ? fr!.name : work.title,
          targetHref,
          work: toWorkSummary(work),
          detail: describeLog(work, facts),
          rating: ev.rating,
          review: ev.review,
          containsSpoilers: ev.containsSpoilers,
          jump,
          list: null,
          likes: likes.get(ev.id) ?? 0,
          likedByMe: liked.has(ev.id),
          comments: comments.get(ev.id) ?? 0,
        };
      });

      const last = page[page.length - 1];
      return { items, nextCursor: hasMore && last ? `${last.micros}_${last.id}` : null };
    });

    // Likes and comments only on entries the viewer is allowed to see.
    async function visibleEvent(eventId: string, viewerId: string) {
      const [ev] = await db.select().from(logEvents).where(eq(logEvents.id, eventId)).limit(1);
      if (!ev) return null;
      if (!ev.shared && ev.userId !== viewerId) return null;
      return ev;
    }

    const likeCount = async (eventId: string) =>
      (await db.select({ n: count() }).from(logLikes).where(eq(logLikes.logEventId, eventId)))[0]?.n ?? 0;

    app.put("/logs/:id/like", { schema: { params: idParams } }, async (req, reply) => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      if (!(await visibleEvent(req.params.id, userId))) return reply.code(404).send({ error: "Not found" });
      await db.insert(logLikes).values({ logEventId: req.params.id, userId }).onConflictDoNothing();
      return { likes: await likeCount(req.params.id) };
    });

    app.delete("/logs/:id/like", { schema: { params: idParams } }, async (req, reply) => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      await db.delete(logLikes).where(and(eq(logLikes.logEventId, req.params.id), eq(logLikes.userId, userId)));
      return { likes: await likeCount(req.params.id) };
    });

    app.get("/logs/:id/comments", { schema: { params: idParams } }, async (req, reply): Promise<CommentDto[] | undefined> => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      if (!(await visibleEvent(req.params.id, userId))) return reply.code(404).send({ error: "Not found" });
      const rows = await db
        .select({ c: logComments, user: users })
        .from(logComments)
        .innerJoin(users, eq(users.id, logComments.userId))
        .where(eq(logComments.logEventId, req.params.id))
        .orderBy(asc(logComments.createdAt))
        .limit(200);
      return rows.map(({ c, user }) => ({ id: c.id, user: toUserSummary(user), body: c.body, createdAt: c.createdAt.toISOString() }));
    });

    app.post(
      "/logs/:id/comments",
      { schema: { params: idParams, body: commentInput } },
      async (req, reply): Promise<CommentDto | undefined> => {
        const userId = requireUser(req, reply);
        if (!userId) return;
        if (!(await visibleEvent(req.params.id, userId))) return reply.code(404).send({ error: "Not found" });
        const [c] = await db.insert(logComments).values({ logEventId: req.params.id, userId, body: req.body.body }).returning();
        const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
        return { id: c!.id, user: toUserSummary(user!), body: c!.body, createdAt: c!.createdAt.toISOString() };
      },
    );
  };
