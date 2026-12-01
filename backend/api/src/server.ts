import { applySchema, openDatabase, startOutboxLoop } from "@canon/db";
import { buildApp } from "./app";

const database = await openDatabase();
await applySchema(database);

// Embedded PGlite allows only one process, so the API also runs the outbox worker.
// With a real Postgres, run backend/worker separately (and scale it on its own).
const runInlineWorker = database.driver === "pglite" || process.env.INLINE_WORKER === "true";
const stopWorker = runInlineWorker ? startOutboxLoop(database.db) : () => {};

const app = await buildApp(database.db);
const port = Number(process.env.API_PORT ?? 4000);
await app.listen({ port, host: "0.0.0.0" });
app.log.info(`API docs at http://localhost:${port}/docs (db: ${database.driver}, inline worker: ${runInlineWorker})`);

const shutdown = async () => {
  stopWorker();
  await app.close();
  await database.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
