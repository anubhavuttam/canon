import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import Fastify from "fastify";
import { jsonSchemaTransform, serializerCompiler, validatorCompiler, type ZodTypeProvider } from "fastify-type-provider-zod";
import type { Db } from "@canon/db";
import { authRoutes, registerAuth } from "./auth";
import { authConfigFromEnv, createAuth, isLocalUrl, type AuthOptions } from "./better-auth";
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
    trustProxy: parseTrustProxy(options.trustProxy ?? process.env.TRUST_PROXY ?? "loopback"),
    logger: options.logger === false ? false : { level: process.env.LOG_LEVEL ?? "info" },
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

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
  await app.register(rateLimit, {
    max: options.rateLimitMax ?? Number(process.env.RATE_LIMIT_MAX ?? 300),
    timeWindow: "1 minute",
  });
  // OpenAPI spec at /docs/json → generate clients for partners or other languages later.
  await app.register(swagger, {
    openapi: { info: { title: "canon API", version: "0.1.0" } },
    transform: jsonSchemaTransform,
  });
  await app.register(swaggerUi, { routePrefix: "/docs" });

  const auth = createAuth(db, authConfig);
  registerAuth(app, db, auth);
  await authRoutes(app, auth);

  app.get("/health", async () => ({ ok: true }));
  await app.register(franchiseRoutes(db));
  await app.register(workRoutes(db));
  await app.register(entryRoutes(db));
  await app.register(meRoutes(db));
  await app.register(feedRoutes(db));
  await app.register(userRoutes(db));
  await app.register(searchRoutes(db));
  await app.register(editorRoutes(db));

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
