import { applyLocalSchema, openDatabase, startOutboxLoop } from "@canon/db";
import { buildApp } from "./app";
import { initSentry } from "./sentry";

const onServerError = initSentry();

if (process.env.VERCEL && !process.env.DATABASE_URL) throw new Error("DATABASE_URL must be set in the Vercel project");

const database = await openDatabase();
// Deploys update the hosted schema while building (vercel.json).
if (!process.env.VERCEL) await applyLocalSchema(database);

// Each write processes its own outbox events, so this loop (or backend/worker) only catches leftovers.
// Embedded PGlite allows only one process, so there the API runs it.
const runInlineWorker = database.driver === "pglite" || process.env.INLINE_WORKER === "true";
const stopWorker = runInlineWorker ? startOutboxLoop(database.db) : () => {};

const app = await buildApp(database.db, { allowDevHeader: !database.hosted, onServerError });

if (process.env.VERCEL) {
  // Vercel swaps out listen() while it loads this file: its stand-in only keeps the server, and Vercel starts
  // it on a port of its own once the file has finished loading. The stand-in never reports "listening", so
  // awaiting listen here would stop the file from ever finishing, and every request would fail after 60 s
  // (INTERNAL_FUNCTION_INVOCATION_FAILED, with nothing in the logs). The port and host are ignored there.
  app.listen({ port: Number(process.env.PORT ?? 3000), host: "0.0.0.0" }).catch((err: unknown) => {
    app.log.error(err, "the API couldn't start");
    process.exit(1);
  });
} else {
  const port = Number(process.env.API_PORT ?? 4000);
  await app.listen({ port, host: "0.0.0.0" });
  app.log.info(`API docs at http://localhost:${port}/docs (db: ${database.driver}, inline worker: ${runInlineWorker})`);
}

const shutdown = async () => {
  stopWorker();
  await app.close();
  await database.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
