import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import Fastify, { type FastifyError, type FastifyRequest } from "fastify";
import { jsonSchemaTransform, serializerCompiler, validatorCompiler, type ZodTypeProvider } from "fastify-type-provider-zod";
import { retryOutbox, type Db } from "@canon/db";
import { authRoutes, registerAuth } from "./auth";
import { authConfigFromEnv, createAuth, isLocalUrl, type AuthOptions } from "./better-auth";
import { accountRoutes } from "./routes/account";
import { editorRoutes } from "./routes/editor";
import { entryRoutes } from "./routes/entries";
import { feedRoutes } from "./routes/feed";
import { franchiseRoutes } from "./routes/franchises";
import { meRoutes } from "./routes/me";
import { searchRoutes } from "./routes/search";
import { userRoutes } from "./routes/users";
import { workRoutes } from "./routes/works";

export interface AppOptions {
  /** Requests per minute per IP (default RATE_LIMIT_MAX or 300). */
  rateLimitMax?: number;
  logger?: boolean;
  /** Overrides for sign-in settings (tests capture reset emails this way). Defaults come from env. */
  auth?: Partial<AuthOptions>;
  /** Which proxies may set X-Forwarded-For (default TRUST_PROXY, or loopback only). See parseTrustProxy. */
  trustProxy?: string;
  /** False when the database is hosted: turns off the x-user-id development header. Default true. */
  allowDevHeader?: boolean;
  /** The daily catch-up job (GET /cron/outbox) must send this as a bearer token. Default CRON_SECRET; unset = off. */
  cronSecret?: string;
  /** Shared with the website's server, so its calls can be told apart from visitors'. Default INTERNAL_API_KEY. */
  internalKey?: string;
  /** Called with each error that becomes a 5xx response, before it is sent (server.ts reports it to Sentry). */
  onServerError?: (error: FastifyError, request: FastifyRequest) => Promise<void>;
}

/**
 * Browsers reach the API through the website's /api proxy, so the API sees the proxy's address, not
 * the visitor's. Trusting X-Forwarded-For from the proxy (and only from it) makes rate limits per
 * visitor again. Values: "true", a hop count, or comma-separated addresses/CIDRs ("loopback" is
 * 127.0.0.0/8 and ::1). The default trusts only this computer, where the dev web server runs.
 * The header is used as received, so whatever sits in front of the website must set it.
 */
function parseTrustProxy(value: string): boolean | string | ((address: string, hop: number) => boolean) {
  if (value === "true") return true;
  if (value === "false") return false;
  if (/^\d+$/.test(value)) {
    const hops = Number(value);
    return (_address, hop) => hop < hops;
  }
  return value;
}

export async function buildApp(db: Db, options: AppOptions = {}) {
  const authConfig = authConfigFromEnv(options.auth);
  const app = Fastify({
    // On Vercel the API is only reachable through Vercel's proxy, which sets X-Forwarded-For itself.
    trustProxy: parseTrustProxy(options.trustProxy ?? process.env.TRUST_PROXY ?? (process.env.VERCEL ? "true" : "loopback")),
    // Vercel sends the website's /api/* here with the path unchanged (locally, Next.js strips /api first).
    // Better Auth's own endpoints really do live under /api/auth.
    rewriteUrl: (req) => {
      const url = req.url ?? "/";
      return url.startsWith("/api/") && !url.startsWith("/api/auth/") ? url.slice("/api".length) : url;
    },
    logger: options.logger === false ? false : { level: process.env.LOG_LEVEL ?? "info" },
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  const onServerError = options.onServerError;
  if (onServerError) {
    // Validation errors and other 4xx answers are the caller's mistake, not a bug, so only 5xx are reported.
    app.addHook("onError", async (request, _reply, error) => {
      if ((error.statusCode ?? 500) >= 500) await onServerError(error, request);
    });
  }

  // The website calls the API through its own /api proxy, so browsers rarely need CORS. Allow only the
  // website (plus CORS_ORIGINS, comma-separated), and any localhost origin outside production for Expo web.
  const webOrigin = authConfig.baseURL ? new URL(authConfig.baseURL).origin : null;
  const allowedOrigins = new Set([webOrigin, ...(process.env.CORS_ORIGINS ?? "").split(",").map((o) => o.trim())].filter(Boolean));
  await app.register(cors, {
    origin: (origin, cb) =>
      cb(null, !origin || allowedOrigins.has(origin) || (process.env.NODE_ENV !== "production" && isLocalUrl(origin))),
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
  });
  // Pages are rendered by the website's server, so those calls all come from its address. With the shared
  // key it can name the visitor (counted like any other request), or send none: that's cached public data,
  // the same for everyone, and isn't counted. Without the key both headers are ignored.
  const internalKey = options.internalKey ?? process.env.INTERNAL_API_KEY;
  const fromWebsite = (req: FastifyRequest) => Boolean(internalKey) && req.headers["x-internal-key"] === internalKey;
  const namedVisitor = (req: FastifyRequest) => (fromWebsite(req) && req.headers["x-visitor-ip"]?.toString()) || null;
  await app.register(rateLimit, {
    max: options.rateLimitMax ?? Number(process.env.RATE_LIMIT_MAX ?? 300),
    timeWindow: "1 minute",
    keyGenerator: (req) => namedVisitor(req) ?? req.ip,
    allowList: (req) => fromWebsite(req) && !namedVisitor(req),
  });
  // OpenAPI spec at /docs/json → generate clients for partners or other languages later.
  await app.register(swagger, {
    openapi: { info: { title: "canon API", version: "0.1.0" } },
    transform: jsonSchemaTransform,
  });
  // Only in development: the page needs static files that the hosted bundle doesn't carry.
  if (process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
    const { default: swaggerUi } = await import("@fastify/swagger-ui");
    await app.register(swaggerUi, { routePrefix: "/docs" });
  }

  const auth = createAuth(db, authConfig);
  registerAuth(app, db, auth, options.allowDevHeader);
  await authRoutes(app, auth);

  app.get("/health", async () => ({ ok: true }));
  // Vercel calls this daily (vercel.json) for events whose request stopped before processing them, or that kept failing.
  // It also keeps a free Supabase project from being paused as inactive.
  const cronSecret = options.cronSecret ?? process.env.CRON_SECRET;
  app.get("/cron/outbox", async (req, reply) => {
    if (!cronSecret || req.headers.authorization !== `Bearer ${cronSecret}`) return reply.code(401).send({ error: "Unauthorized" });
    return retryOutbox(db);
  });
  await app.register(franchiseRoutes(db));
  await app.register(workRoutes(db));
  await app.register(entryRoutes(db));
  await app.register(meRoutes(db));
  await app.register(accountRoutes(db, auth));
  await app.register(feedRoutes(db));
  await app.register(userRoutes(db));
  await app.register(searchRoutes(db));
  await app.register(editorRoutes(db));

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
