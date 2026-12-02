import { readdir, readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { applyLocalSchema, importCatalogue, openDatabase, processOutbox } from "../index";

// `pnpm db:import [path/to/catalogue.json]`: stages and promotes a bundle built by data-engineering
// (`uv run canon-data build`). With no path, the newest data-engineering/data/out/<run>/catalogue.json.
// With the embedded database, stop `pnpm dev` first: only one process can open it.

const outDir = fileURLToPath(new URL("../../../../data-engineering/data/out/", import.meta.url));

async function newestBundle(): Promise<string> {
  const runs = (await readdir(outDir).catch(() => [] as string[])).sort().reverse();
  for (const run of runs) {
    const path = `${outDir}${run}/catalogue.json`;
    if (await stat(path).then(() => true, () => false)) return path;
  }
  throw new Error(`No catalogue bundle in ${outDir}. Build one first: cd data-engineering && uv run canon-data build`);
}

const path = process.argv[2] ?? (await newestBundle());
const bundle: unknown = JSON.parse(await readFile(path, "utf8"));

const database = await openDatabase();
try {
  await applyLocalSchema(database);
  const result = await importCatalogue(database.db, bundle);
  // Build the release orders now, so the first page load shows them.
  while ((await processOutbox(database.db)) > 0) {
    // drain
  }
  console.log(`Imported ${path}`);
  console.log(
    `  franchises created: ${result.franchisesCreated}\n` +
      `  works created: ${result.worksCreated}, filled in: ${result.worksUpdated}, unchanged: ${result.worksUnchanged}\n` +
      `  franchise links added: ${result.franchiseLinksAdded}, relations added: ${result.relationsAdded}`,
  );
  if (result.idConflicts.length) {
    console.warn(`  ${result.idConflicts.length} external IDs already belong to other works (left as they are):`);
    for (const c of result.idConflicts.slice(0, 10)) console.warn(`    ${c.source}:${c.id} (${c.work})`);
  }
} finally {
  await database.close();
}
