import { and, eq } from "drizzle-orm";
import type { MediaType, ProgressUnit, RelationKind } from "@canon/core";
import {
  applySchema,
  externalIds,
  franchises,
  franchiseWorks,
  openDatabase,
  workRelations,
  works,
  workTitles,
  type Tx,
} from "@canon/db";

// Imports an anime or manga and everything AniList relates to it
// (source manga, sequels, light novels, side stories…) as one franchise.
//
//   pnpm sync:anilist "Frieren"
//   pnpm sync:anilist "Chainsaw Man" --manga
//
// With embedded PGlite, stop the API first (only one process can open the database).
// Check AniList's API terms before using this data commercially.

const ANILIST_URL = "https://graphql.anilist.co";

const MEDIA_FIELDS = `
  id idMal type format
  title { romaji english native }
  description(asHtml: false)
  startDate { year }
  episodes chapters volumes
  coverImage { large }
`;

const QUERY = `
  query ($search: String, $type: MediaType) {
    Media(search: $search, type: $type) {
      ${MEDIA_FIELDS}
      relations { edges { relationType node { ${MEDIA_FIELDS} } } }
    }
  }
`;

interface AniMedia {
  id: number;
  idMal: number | null;
  type: "ANIME" | "MANGA";
  format: string | null;
  title: { romaji: string | null; english: string | null; native: string | null };
  description: string | null;
  startDate: { year: number | null };
  episodes: number | null;
  chapters: number | null;
  volumes: number | null;
  coverImage: { large: string | null } | null;
}
interface AniRoot extends AniMedia {
  relations: { edges: { relationType: string; node: AniMedia }[] };
}

/**
 * AniList edges describe the NODE relative to the ROOT ("node is the SEQUEL of root").
 * Our relations read "<from> is a <kind> of <to>". Returns null for types we skip.
 */
function mapRelation(relationType: string): { kind: RelationKind; nodeIsFrom: boolean } | null {
  switch (relationType) {
    case "ADAPTATION":
      return { kind: "adaptation", nodeIsFrom: true };
    case "SOURCE":
      return { kind: "adaptation", nodeIsFrom: false }; // root is an adaptation of node
    case "SEQUEL":
      return { kind: "sequel", nodeIsFrom: true };
    case "PREQUEL":
      return { kind: "prequel", nodeIsFrom: true };
    case "SIDE_STORY":
      return { kind: "side_story", nodeIsFrom: true };
    case "SPIN_OFF":
      return { kind: "spin_off", nodeIsFrom: true };
    case "ALTERNATIVE":
      return { kind: "alternative", nodeIsFrom: true };
    default:
      return null; // CHARACTER, SUMMARY, COMPILATION, OTHER…
  }
}

function mapType(m: AniMedia): { type: MediaType; unit: ProgressUnit; total: number | null } {
  if (m.type === "ANIME") {
    if (m.format === "MOVIE") return { type: "movie", unit: "none", total: null };
    return { type: "anime", unit: "episode", total: m.episodes };
  }
  if (m.format === "NOVEL") return { type: "light_novel", unit: "volume", total: m.volumes };
  return { type: "manga", unit: "chapter", total: m.chapters };
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .slice(0, 80) || "untitled";

const mainTitle = (m: AniMedia) => m.title.english ?? m.title.romaji ?? m.title.native ?? `AniList ${m.id}`;
const stripHtml = (s: string | null) => (s ? s.replace(/<[^>]+>/g, "").trim() : null);

async function upsertWork(tx: Tx, m: AniMedia): Promise<string> {
  const [known] = await tx
    .select({ workId: externalIds.workId })
    .from(externalIds)
    .where(and(eq(externalIds.source, "anilist"), eq(externalIds.externalId, String(m.id))))
    .limit(1);

  const { type, unit, total } = mapType(m);
  const values = {
    type,
    title: mainTitle(m),
    synopsis: stripHtml(m.description),
    releaseYear: m.startDate.year,
    progressUnit: unit,
    totalUnits: total,
    coverUrl: m.coverImage?.large ?? null,
    updatedAt: new Date(),
  };

  if (known) {
    await tx.update(works).set(values).where(eq(works.id, known.workId));
    return known.workId;
  }

  const [row] = await tx
    .insert(works)
    .values({ ...values, slug: `${slugify(mainTitle(m))}-${m.id}` })
    .returning({ id: works.id });
  const workId = row!.id;

  await tx.insert(externalIds).values({ workId, source: "anilist", externalId: String(m.id) });
  if (m.idMal) {
    await tx.insert(externalIds).values({ workId, source: "mal", externalId: String(m.idMal) }).onConflictDoNothing();
  }
  const titles = [
    { title: m.title.english, language: "en" },
    { title: m.title.romaji, language: "ja-Latn" },
    { title: m.title.native, language: "ja" },
  ].filter((t): t is { title: string; language: string } => !!t.title);
  for (const t of titles) {
    await tx.insert(workTitles).values({ workId, title: t.title, language: t.language, isPrimary: t.title === values.title });
  }
  return workId;
}

// ---- main ----
const args = process.argv.slice(2);
const search = args.filter((a) => !a.startsWith("--")).join(" ");
const mediaType = args.includes("--manga") ? "MANGA" : "ANIME";
if (!search) {
  console.error('Usage: pnpm sync:anilist "<title>" [--manga]');
  process.exit(1);
}

const res = await fetch(ANILIST_URL, {
  method: "POST",
  headers: { "content-type": "application/json", accept: "application/json" },
  body: JSON.stringify({ query: QUERY, variables: { search, type: mediaType } }),
});
if (!res.ok) {
  console.error(`AniList request failed: ${res.status} ${await res.text()}`);
  process.exit(1);
}
const json = (await res.json()) as { data?: { Media: AniRoot | null } };
const root = json.data?.Media;
if (!root) {
  console.error(`Nothing found on AniList for "${search}".`);
  process.exit(1);
}

const database = await openDatabase();
await applySchema(database);

await database.db.transaction(async (tx) => {
  const rootId = await upsertWork(tx, root);

  // One franchise per root title; reuse it if the root already belongs to one.
  const [existingLink] = await tx
    .select({ franchiseId: franchiseWorks.franchiseId })
    .from(franchiseWorks)
    .where(eq(franchiseWorks.workId, rootId))
    .limit(1);
  let franchiseId = existingLink?.franchiseId;
  if (!franchiseId) {
    const [f] = await tx
      .insert(franchises)
      .values({ slug: `${slugify(mainTitle(root))}-${root.id}`, name: mainTitle(root), description: stripHtml(root.description) })
      .returning({ id: franchises.id });
    franchiseId = f!.id;
  }
  await tx.insert(franchiseWorks).values({ franchiseId, workId: rootId }).onConflictDoNothing();

  let linked = 0;
  for (const edge of root.relations.edges) {
    const mapped = mapRelation(edge.relationType);
    if (!mapped) continue;
    const nodeId = await upsertWork(tx, edge.node);
    await tx.insert(franchiseWorks).values({ franchiseId, workId: nodeId }).onConflictDoNothing();
    const [fromWorkId, toWorkId] = mapped.nodeIsFrom ? [nodeId, rootId] : [rootId, nodeId];
    await tx.insert(workRelations).values({ fromWorkId, toWorkId, kind: mapped.kind }).onConflictDoNothing();
    linked++;
  }
  console.log(`Imported "${mainTitle(root)}" with ${linked} related works.`);
});

await database.close();
