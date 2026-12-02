import { applySchema, openDatabase } from "../index";

// Hosted databases (live and the team's dev one) are shared, so changing one needs --hosted.
// Deploys pass it (vercel.json); by hand, only do it from an up-to-date main.
const database = await openDatabase();
if (database.hosted && !process.argv.includes("--hosted")) {
  console.error("DATABASE_URL is a hosted database. Nothing was changed. Merging to main updates it; to do it by hand, add --hosted.");
  await database.close();
  process.exit(1);
}
await applySchema(database);
console.log(`Schema applied (${database.driver}).`);
await database.close();
