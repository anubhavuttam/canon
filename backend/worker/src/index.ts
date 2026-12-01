import { openDatabase, startOutboxLoop } from "@canon/db";

// Standalone outbox worker for when the API runs on a real Postgres (DATABASE_URL).
// Run as many copies as you need; SKIP LOCKED keeps them from colliding.
const database = await openDatabase();
if (database.driver === "pglite") {
  console.error(
    "The worker needs DATABASE_URL (real Postgres). With embedded PGlite the API already runs this loop itself.",
  );
  await database.close();
  process.exit(1);
}

const stop = startOutboxLoop(database.db, 500);
console.log("Outbox worker running.");

const shutdown = async () => {
  stop();
  await database.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
