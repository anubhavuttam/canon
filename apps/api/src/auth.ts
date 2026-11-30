import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import { users, type Db } from "@canon/db";

declare module "fastify" {
  interface FastifyRequest {
    userId: string | null;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * DEV-ONLY auth placeholder.
 * - `x-user-id: <uuid>` header picks the user.
 * - Without it, outside production, requests act as the seeded "demo" user.
 * Replace with Better Auth (sessions stored in your own Postgres) before launch.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- accept an instance with any type provider
export function registerAuth(app: FastifyInstance<any, any, any, any, any>, db: Db) {
  let demoUserId: string | null | undefined;

  app.decorateRequest("userId", null);
  app.addHook("onRequest", async (req) => {
    const header = req.headers["x-user-id"];
    if (typeof header === "string" && UUID.test(header)) {
      req.userId = header;
      return;
    }
    if (process.env.NODE_ENV === "production") return;
    if (demoUserId === undefined) {
      const [demo] = await db.select({ id: users.id }).from(users).where(eq(users.username, "demo")).limit(1);
      demoUserId = demo?.id ?? null;
    }
    req.userId = demoUserId ?? null;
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
