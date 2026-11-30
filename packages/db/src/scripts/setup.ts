import { applySchema, openDatabase } from "../index";

const database = await openDatabase();
await applySchema(database);
console.log(`Schema applied (${database.driver}).`);
await database.close();
