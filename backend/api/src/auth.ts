import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { fromNodeHeaders } from "better-auth/node";
import { eq } from "drizzle-orm";
import type { UserRole } from "@canon/core";
import { users, type Db } from "@canon/db";
import { isLocalDevelopment, type Auth } from "./better-auth";

declare module "fastify" {
  interface FastifyRequest {
    userId: string | null;
    userRole: UserRole | null;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AUTH_PREFIX = "/api/auth/";

/**
 * Who is making the request:
 * 1. A Better Auth session cookie (the web app; sessions are stored in Postgres).
 * 2. Local development only: `x-user-id: <uuid>`, for tests, scripts and the mobile app until it
 *    gets real sign-in. Ignored when NODE_ENV is production, the site isn't on localhost, or the
 *    database is hosted (`allowDevHeader` false): anyone on the same network can reach a local API.
 * Nobody else is signed in. (The old fallback to the seeded "demo" user is gone: sign in as demo instead.)
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- accept an instance with any type provider
export function registerAuth(app: FastifyInstance<any, any, any, any, any>, db: Db, auth: Auth, allowDevHeader = true) {
  // Read per request so tests can switch NODE_ENV.
  const devHeaderAllowed = () => allowDevHeader && isLocalDevelopment(auth.options.baseURL);

  app.decorateRequest("userId", null);
  app.decorateRequest("userRole", null);
  app.addHook("onRequest", async (req) => {
    if (req.url.startsWith(AUTH_PREFIX)) return;

    let userId: string | null = null;
    if (req.headers.cookie) {
      const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      userId = session?.user.id ?? null;
    }
    if (!userId && devHeaderAllowed()) {
      const header = req.headers["x-user-id"];
      if (typeof header === "string" && UUID.test(header)) userId = header;
    }
    if (!userId) return;

    const [user] = await db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
    req.userId = user?.id ?? null;
    req.userRole = user?.role ?? null;
  });
}

/**
 * Better Auth's own endpoints (sign up, sign in, sign out, Google, password reset) at /api/auth/*.
 * Bodies are passed through untouched, so Better Auth sees exactly what the browser sent.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- accept an instance with any type provider
export async function authRoutes(app: FastifyInstance<any, any, any, any, any>, auth: Auth) {
  await app.register(async (scope) => {
    scope.removeAllContentTypeParsers();
    scope.addContentTypeParser("*", { parseAs: "string" }, (_req, body, done) => done(null, body));

    scope.route({
      method: ["GET", "POST"],
      url: `${AUTH_PREFIX}*`,
      // Sign-in attempts get a tighter limit than the rest of the API.
      config: { rateLimit: { max: Number(process.env.AUTH_RATE_LIMIT_MAX ?? 30), timeWindow: "1 minute" } },
      async handler(req, reply) {
        const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
        const body = typeof req.body === "string" && req.body.length ? req.body : undefined;
        const response = await auth.handler(
          new Request(url, { method: req.method, headers: fromNodeHeaders(req.headers), ...(body && { body }) }),
        );
        reply.status(response.status);
        response.headers.forEach((value, key) => {
          if (key !== "set-cookie") reply.header(key, value);
        });
        const cookies = response.headers.getSetCookie();
        if (cookies.length) reply.header("set-cookie", cookies);
        return reply.send(response.body ? await response.text() : null);
      },
    });
  });

  // Which sign-in options the website should show.
  app.get("/auth-providers", async () => ({ google: Boolean(auth.options.socialProviders?.google) }));
}

/** Use in routes that need a signed-in user. Returns the id, or sends 401 and returns null. */
export function requireUser(req: FastifyRequest, reply: FastifyReply): string | null {
  if (!req.userId) {
    void reply.code(401).send({ error: "Sign in required" });
    return null;
  }
  return req.userId;
}

/** Editor tools: editors and admins only. Sends 401/403 and returns null otherwise. */
export function requireEditor(req: FastifyRequest, reply: FastifyReply): string | null {
  const userId = requireUser(req, reply);
  if (!userId) return null;
  if (req.userRole !== "editor" && req.userRole !== "admin") {
    void reply.code(403).send({ error: "Editors only" });
    return null;
  }
  return userId;
}
