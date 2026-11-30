import { desc, eq, inArray, or } from "drizzle-orm";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { FeedItem } from "@canon/core";
import { follows, logEvents, users, works, type Db } from "@canon/db";
import { requireUser } from "../auth";
import { toWorkSummary } from "../mappers";

export const feedRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    // Fan-out on read: fine up to a lot of users. At large scale, switch to
    // precomputed per-user timelines written by the outbox worker (fan-out on write).
    app.get("/feed", async (req, reply): Promise<FeedItem[] | undefined> => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      const followees = db.select({ id: follows.followeeId }).from(follows).where(eq(follows.followerId, userId));
      const rows = await db
        .select({ event: logEvents, username: users.username, work: works })
        .from(logEvents)
        .innerJoin(users, eq(users.id, logEvents.userId))
        .innerJoin(works, eq(works.id, logEvents.workId))
        .where(or(eq(logEvents.userId, userId), inArray(logEvents.userId, followees)))
        .orderBy(desc(logEvents.createdAt))
        .limit(50);
      return rows.map(({ event, username, work }) => ({
        id: event.id,
        username,
        work: toWorkSummary(work),
        rating: event.rating,
        review: event.review,
        containsSpoilers: event.containsSpoilers,
        loggedOn: event.loggedOn,
      }));
    });
  };
