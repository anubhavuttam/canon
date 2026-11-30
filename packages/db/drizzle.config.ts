import { defineConfig } from "drizzle-kit";

// For when you move to generated migrations against a real Postgres:
//   DATABASE_URL=... pnpm --filter @canon/db exec drizzle-kit generate
// The starter uses the hand-written sql/0000_init.sql instead (see README).
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./migrations",
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgres://canon:canon@localhost:5432/canon" },
});
