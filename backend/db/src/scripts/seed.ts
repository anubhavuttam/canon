import { eq } from "drizzle-orm";
import type { EntryStatus, MediaType, ProgressUnit, RelationKind } from "@canon/core";
import {
  applySchema,
  enqueue,
  franchises,
  franchiseWorks,
  openDatabase,
  processOutbox,
  userEntries,
  users,
  workRelations,
  works,
} from "../index";

// Sample data: The Last of Us franchise + a demo user.
// Works, years and lengths are real; the demo user's statuses and ratings are made up.

type SeedWork = {
  key: string;
  slug: string;
  type: MediaType;
  title: string;
  releaseYear: number;
  progressUnit: ProgressUnit;
  totalUnits: number | null;
  synopsis?: string;
};

const SEED_WORKS: SeedWork[] = [
  { key: "game2013", slug: "the-last-of-us-2013", type: "game", title: "The Last of Us", releaseYear: 2013, progressUnit: "hour", totalUnits: 15, synopsis: "A smuggler, Joel, escorts a teenager, Ellie, across a ruined America twenty years after a fungal outbreak." },
  { key: "comic", slug: "the-last-of-us-american-dreams", type: "comic", title: "The Last of Us: American Dreams", releaseYear: 2013, progressUnit: "issue", totalUnits: 4 },
  { key: "leftBehind", slug: "the-last-of-us-left-behind", type: "game", title: "The Last of Us: Left Behind", releaseYear: 2014, progressUnit: "hour", totalUnits: 3 },
  { key: "part2", slug: "the-last-of-us-part-ii", type: "game", title: "The Last of Us Part II", releaseYear: 2020, progressUnit: "hour", totalUnits: 25 },
  { key: "part1", slug: "the-last-of-us-part-i", type: "game", title: "The Last of Us Part I", releaseYear: 2022, progressUnit: "hour", totalUnits: 15 },
  { key: "s1", slug: "the-last-of-us-season-1", type: "show", title: "The Last of Us: Season 1", releaseYear: 2023, progressUnit: "episode", totalUnits: 9 },
  { key: "s2", slug: "the-last-of-us-season-2", type: "show", title: "The Last of Us: Season 2", releaseYear: 2025, progressUnit: "episode", totalUnits: 7 },
];

// "<from> is a <kind> of <to>"
const SEED_RELATIONS: [from: string, kind: RelationKind, to: string][] = [
  ["comic", "prequel", "game2013"],
  ["leftBehind", "side_story", "game2013"],
  ["part2", "sequel", "game2013"],
  ["part1", "remake", "game2013"],
  ["s1", "adaptation", "game2013"],
  ["s1", "adaptation", "leftBehind"],
  ["s2", "adaptation", "part2"],
  ["s2", "sequel", "s1"],
];

const DEMO_ENTRIES: [key: string, status: EntryStatus, rating: number | null, progress: number][] = [
  ["game2013", "completed", 100, 15],
  ["comic", "planned", null, 0],
  ["leftBehind", "completed", 90, 3],
  ["part2", "completed", 80, 25],
  ["s1", "completed", 90, 9],
  ["s2", "completed", 70, 7],
];

const database = await openDatabase();
await applySchema(database);
const { db } = database;

const existing = await db.select().from(franchises).where(eq(franchises.slug, "the-last-of-us")).limit(1);
if (existing.length > 0) {
  console.log("Seed data already present, nothing to do.");
  await database.close();
  process.exit(0);
}

await db.transaction(async (tx) => {
  const [franchise] = await tx
    .insert(franchises)
    .values({
      slug: "the-last-of-us",
      name: "The Last of Us",
      description:
        "Twenty years after a fungal outbreak collapses society, a smuggler named Joel is hired to get a teenager, Ellie, across a ruined America.",
    })
    .returning();

  const ids = new Map<string, string>();
  for (const [i, w] of SEED_WORKS.entries()) {
    const { key, ...values } = w;
    const [row] = await tx.insert(works).values(values).returning({ id: works.id });
    ids.set(key, row!.id);
    await tx.insert(franchiseWorks).values({ franchiseId: franchise!.id, workId: row!.id, position: i });
  }

  for (const [from, kind, to] of SEED_RELATIONS) {
    await tx.insert(workRelations).values({ fromWorkId: ids.get(from)!, toWorkId: ids.get(to)!, kind });
  }

  const [demo] = await tx.insert(users).values({ username: "demo", displayName: "Demo User" }).returning();
  for (const [key, status, rating, progress] of DEMO_ENTRIES) {
    const workId = ids.get(key)!;
    await tx.insert(userEntries).values({ userId: demo!.id, workId, status, rating, progress });
    if (rating != null) {
      await enqueue(tx, { type: "entry.rating_changed", payload: { workId, oldRating: null, newRating: rating } });
    }
  }
  console.log(`Demo user id: ${demo!.id}`);
});

// Compute rating aggregates now so the first page load shows them.
await processOutbox(db);
console.log("Seeded The Last of Us franchise.");
await database.close();
