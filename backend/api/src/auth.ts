import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import type { UserRole } from "@canon/core";
import { users, type Db } from "@canon/db";

declare module "fastify" {
  interface FastifyRequest {
    userId: string | null;
    userRole: UserRole | null;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * DEV-ONLY auth placeholder, until Better Auth (sessions in Postgres) replaces it.
 * - Outside production, `x-user-id: <uuid>` picks the user; without it, requests act as
 *   the seeded "demo" user.
 * - In production the header is ignored, so nobody is signed in until real auth lands.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- accept an instance with any type provider
export function registerAuth(app: FastifyInstance<any, any, any, any, any>, db: Db) {
  const isProduction = () => process.env.NODE_ENV === "production";

  app.decorateRequest("userId", null);
  app.decorateRequest("userRole", null);
  app.addHook("onRequest", async (req) => {
    if (isProduction()) return;
    const header = req.headers["x-user-id"];
    const [user] =
      typeof header === "string" && UUID.test(header)
        ? await db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, header)).limit(1)
        : typeof header === "string"
          ? [] // a malformed id never falls back to the demo user
          : await db.select({ id: users.id, role: users.role }).from(users).where(eq(users.username, "demo")).limit(1);
    req.userId = user?.id ?? null;
    req.userRole = user?.role ?? null;
  });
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
