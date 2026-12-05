// `next build` writes its build folder into next-env.d.ts. The tests build into .next-e2e, so put
// back the .next path that's committed; otherwise every test run would leave the file changed.
import { readFileSync, writeFileSync } from "node:fs";

const file = new URL("../next-env.d.ts", import.meta.url);
const text = readFileSync(file, "utf8");
const fixed = text.replaceAll("./.next-e2e/", "./.next/");
if (fixed !== text) writeFileSync(file, fixed);
