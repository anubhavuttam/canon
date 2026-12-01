import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import Fastify from "fastify";
import { jsonSchemaTransform, serializerCompiler, validatorCompiler, type ZodTypeProvider } from "fastify-type-provider-zod";
import type { Db } from "@canon/db";
import { registerAuth } from "./auth";
import { entryRoutes } from "./routes/entries";
import { feedRoutes } from "./routes/feed";
import { franchiseRoutes } from "./routes/franchises";
import { workRoutes } from "./routes/works";

export async function buildApp(db: Db) {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? "info" } }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(cors, { origin: true });
  // OpenAPI spec at /docs/json → generate clients for partners or other languages later.
  await app.register(swagger, {
    openapi: { info: { title: "canon API", version: "0.1.0" } },
    transform: jsonSchemaTransform,
  });
  await app.register(swaggerUi, { routePrefix: "/docs" });

  registerAuth(app, db);

  app.get("/health", async () => ({ ok: true }));
  await app.register(franchiseRoutes(db));
  await app.register(workRoutes(db));
  await app.register(entryRoutes(db));
  await app.register(feedRoutes(db));

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
