import { and, eq, isNotNull } from "drizzle-orm";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { fromNodeHeaders } from "better-auth/node";
import { deleteAccountInput } from "@canon/core";
import { authAccounts, authVerifications, drainOutbox, enqueue, userEntries, users, type Db } from "@canon/db";
import { requireUser } from "../auth";
import type { Auth } from "../better-auth";

/**
 * DELETE /me: deletes the signed-in account and everything logged with it.
 *
 * Better Auth's own /delete-user isn't turned on: without a password it only checks that the session is
 * under a day old, so a stolen cookie could delete an account. Here an account with a password must
 * give it; a Google-only account (no password) needs a sign-in from the last day instead.
 */
export const accountRoutes =
  (db: Db, auth: Auth): FastifyPluginAsyncZod =>
  async (app) => {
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
