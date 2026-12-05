import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { fromNodeHeaders } from "better-auth/node";
import { deleteAccountInput } from "@canon/core";
import {
  authAccounts,
  authVerifications,
  drainOutbox,
  enqueue,
  follows,
  franchiseFollows,
  franchises,
  listItems,
  lists,
  logComments,
  logEvents,
  logLikes,
  userEntries,
  userFavourites,
  users,
  works,
  type Db,
} from "@canon/db";
import { requireUser } from "../auth";
import type { Auth } from "../better-auth";

/**
 * The account as a whole: GET /me/export downloads everything stored about it, and DELETE /me
 * deletes it with everything logged.
 *
 * DELETE /me: Better Auth's own /delete-user isn't turned on: without a password it only checks that the session is
 * under a day old, so a stolen cookie could delete an account. Here an account with a password must
 * give it; a Google-only account (no password) needs a sign-in from the last day instead.
 */
export const accountRoutes =
  (db: Db, auth: Auth): FastifyPluginAsyncZod =>
  async (app) => {
    /**
     * GET /me/export: everything stored about the signed-in account, as a JSON download. Works are
     * named by slug and title so the file still makes sense without canon. No password hashes,
     * sessions or tokens.
     */
    app.get("/me/export", async (req, reply) => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user) return reply.code(401).send({ error: "Sign in required" });

      const work = { slug: works.slug, title: works.title, type: works.type };
      const [signIns, entries, diary, myLists, favourites, following, followers, franchisesFollowed, likes, comments] = await Promise.all([
        db.select({ provider: authAccounts.providerId, since: authAccounts.createdAt }).from(authAccounts).where(eq(authAccounts.userId, userId)),
        db
          .select({ entry: userEntries, work })
          .from(userEntries)
          .innerJoin(works, eq(works.id, userEntries.workId))
          .where(eq(userEntries.userId, userId))
          .orderBy(asc(userEntries.createdAt)),
        db
          .select({ log: logEvents, work })
          .from(logEvents)
          .innerJoin(works, eq(works.id, logEvents.workId))
          .where(eq(logEvents.userId, userId))
          .orderBy(asc(logEvents.loggedOn), asc(logEvents.createdAt)),
        db.select().from(lists).where(eq(lists.userId, userId)).orderBy(asc(lists.createdAt)),
        db
          .select({ position: userFavourites.position, work })
          .from(userFavourites)
          .innerJoin(works, eq(works.id, userFavourites.workId))
          .where(eq(userFavourites.userId, userId))
          .orderBy(asc(userFavourites.position)),
        db
          .select({ username: users.username, since: follows.createdAt })
          .from(follows)
          .innerJoin(users, eq(users.id, follows.followeeId))
          .where(eq(follows.followerId, userId))
          .orderBy(asc(follows.createdAt)),
        db
          .select({ username: users.username, since: follows.createdAt })
          .from(follows)
          .innerJoin(users, eq(users.id, follows.followerId))
          .where(eq(follows.followeeId, userId))
          .orderBy(asc(follows.createdAt)),
        db
          .select({ slug: franchises.slug, name: franchises.name, preferredOrder: franchiseFollows.preferredOrder, since: franchiseFollows.createdAt })
          .from(franchiseFollows)
          .innerJoin(franchises, eq(franchises.id, franchiseFollows.franchiseId))
          .where(eq(franchiseFollows.userId, userId))
          .orderBy(asc(franchiseFollows.createdAt)),
        db
          .select({ logId: logLikes.logEventId, at: logLikes.createdAt })
          .from(logLikes)
          .where(eq(logLikes.userId, userId))
          .orderBy(asc(logLikes.createdAt)),
        db
          .select({ id: logComments.id, logId: logComments.logEventId, body: logComments.body, at: logComments.createdAt })
          .from(logComments)
          .where(eq(logComments.userId, userId))
          .orderBy(asc(logComments.createdAt)),
      ]);
      const items = myLists.length
        ? await db
            .select({ listId: listItems.listId, work })
            .from(listItems)
            .innerJoin(works, eq(works.id, listItems.workId))
            .where(inArray(listItems.listId, myLists.map((l) => l.id)))
            .orderBy(asc(listItems.position))
        : [];

      const exportedAt = new Date();
      const body = {
        format: "canon-export",
        version: 1,
        exportedAt: exportedAt.toISOString(),
        account: {
          username: user.username,
          displayName: user.displayName,
          email: user.email,
          emailVerified: user.emailVerified,
          bio: user.bio,
          role: user.role,
          memberSince: user.createdAt.toISOString(),
          signIns: signIns.map((a) => ({ provider: a.provider, since: a.since.toISOString() })),
          settings: { ratingScale: user.ratingScale, spoilerSafe: user.spoilerSafe, avatarColor: user.avatarColor },
        },
        /** One per work: its current status, progress and rating (0-100). */
        entries: entries.map(({ entry: e, work: w }) => ({
          work: w,
          status: e.status,
          progress: e.progress,
          rating: e.rating,
          startedAt: e.startedAt,
          finishedAt: e.finishedAt,
          platform: e.platform,
          fullCompletion: e.fullCompletion,
          createdAt: e.createdAt.toISOString(),
          updatedAt: e.updatedAt.toISOString(),
        })),
        /** Every log, oldest first, with reviews. `shared: false` were private. */
        diary: diary.map(({ log: l, work: w }) => ({
          id: l.id,
          work: w,
          loggedOn: l.loggedOn,
          status: l.status,
          progress: l.progress,
          progressDelta: l.progressDelta,
          rating: l.rating,
          review: l.review,
          containsSpoilers: l.containsSpoilers,
          isRewatch: l.isRewatch,
          platform: l.platform,
          shared: l.shared,
          createdAt: l.createdAt.toISOString(),
        })),
        lists: myLists.map((l) => ({
          id: l.id,
          title: l.title,
          description: l.description,
          createdAt: l.createdAt.toISOString(),
          works: items.filter((i) => i.listId === l.id).map((i) => i.work),
        })),
        favourites: favourites.map((f) => f.work),
        following: following.map((f) => ({ username: f.username, since: f.since.toISOString() })),
        followers: followers.map((f) => ({ username: f.username, since: f.since.toISOString() })),
        franchisesFollowed: franchisesFollowed.map((f) => ({ ...f, since: f.since.toISOString() })),
        /** Logs (by diary id, anyone's) you liked, and your comments on them. */
        likes: likes.map((l) => ({ logId: l.logId, at: l.at.toISOString() })),
        comments: comments.map((c) => ({ id: c.id, logId: c.logId, body: c.body, at: c.at.toISOString() })),
      };

      const day = exportedAt.toISOString().slice(0, 10);
      return reply
        .header("cache-control", "no-store")
        .header("content-disposition", `attachment; filename="canon-${user.username}-${day}.json"`)
        .type("application/json; charset=utf-8")
        .send(JSON.stringify(body, null, 2));
    });

    app.delete("/me", { schema: { body: deleteAccountInput } }, async (req, reply) => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      // A real sign-in only: the dev x-user-id header can't delete accounts.
      const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      if (session?.user.id !== userId) return reply.code(401).send({ error: "Sign in required" });

      const ctx = await auth.$context;
      const [credential] = await db
        .select({ hash: authAccounts.password })
        .from(authAccounts)
        .where(and(eq(authAccounts.userId, userId), eq(authAccounts.providerId, "credential")))
        .limit(1);
      if (credential?.hash) {
        const password = req.body.password;
        if (!password) return reply.code(400).send({ error: "Enter your password to delete your account." });
        if (!(await ctx.password.verify({ hash: credential.hash, password }))) {
          return reply.code(400).send({ error: "That password isn't right." });
        }
      } else if (Date.now() - new Date(session.session.createdAt).getTime() > ctx.sessionConfig.freshAge * 1000) {
        return reply.code(400).send({ error: "For your safety, sign out and sign in again, then delete your account." });
      }

      await db.transaction(async (tx) => {
        // Works keep running rating totals, so take this account's ratings out of them first.
        const rated = await tx
          .select({ workId: userEntries.workId, rating: userEntries.rating })
          .from(userEntries)
          .where(and(eq(userEntries.userId, userId), isNotNull(userEntries.rating)))
          .for("update");
        for (const r of rated) {
          await enqueue(tx, { type: "entry.rating_changed", payload: { workId: r.workId, oldRating: r.rating, newRating: null } });
        }
        // Unused password-reset links point at the account by id; they have no foreign key.
        await tx.delete(authVerifications).where(eq(authVerifications.value, userId));
        // Everything else goes with the user row (ON DELETE CASCADE): sessions, sign-in accounts, entries,
        // logs, reviews, likes, comments, follows, lists and favourites. Editors' revisions keep no author.
        await tx.delete(users).where(eq(users.id, userId));
      });
      await drainOutbox(db);

      // Sign the browser out. The session rows are already gone; this clears the cookies too.
      const cookies = [ctx.authCookies.sessionToken, ctx.authCookies.sessionData, ctx.authCookies.dontRememberToken];
      reply.header(
        "set-cookie",
        cookies.map(({ name, attributes: a }) =>
          [`${name}=`, `Path=${a.path ?? "/"}`, "Max-Age=0", a.domain && `Domain=${a.domain}`, a.secure && "Secure", a.httpOnly && "HttpOnly", a.sameSite && `SameSite=${a.sameSite}`]
            .filter(Boolean)
            .join("; "),
        ),
      );
      return reply.code(204).send();
    });
  };
