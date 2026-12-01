import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import Fastify from "fastify";
import { jsonSchemaTransform, serializerCompiler, validatorCompiler, type ZodTypeProvider } from "fastify-type-provider-zod";
import type { Db } from "@canon/db";
import { authRoutes, registerAuth } from "./auth";
import { authConfigFromEnv, createAuth, type AuthOptions } from "./better-auth";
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
}

export async function buildApp(db: Db, options: AppOptions = {}) {
  const app = Fastify({
    logger: options.logger === false ? false : { level: process.env.LOG_LEVEL ?? "info" },
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(cors, { origin: true, methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"] });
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

  const auth = createAuth(db, { ...authConfigFromEnv(), ...options.auth });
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
