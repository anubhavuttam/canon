import type { FranchiseDetail, RelationKind } from "@canon/core";

/** "Season 1" instead of "The Last of Us: Season 1" inside its own franchise. */
export function shortTitle(title: string, franchiseName: string): string {
  return title.startsWith(`${franchiseName}: `) ? title.slice(franchiseName.length + 2) : title;
}

const PHRASES: Record<RelationKind, string> = {
  adaptation: "Adapts",
  sequel: "Sequel to",
  prequel: "Prequel to",
  spin_off: "Spin-off of",
  side_story: "Side story to",
  remake: "Remake of",
  alternative: "Another version of",
};

/** "Adapts The Last of Us + Left Behind", "Sequel to The Last of Us", "The original". */
export function relationText(f: Pick<FranchiseDetail, "relations" | "works" | "name">, workId: string): string | null {
  const title = (id: string) => shortTitle(f.works.find((w) => w.id === id)?.title ?? "another work", f.name);
  const out = f.relations.filter((r) => r.fromWorkId === workId);
  if (!out.length) return f.relations.some((r) => r.toWorkId === workId) ? "The original" : null;
  const byKind = new Map<RelationKind, string[]>();
  for (const r of out) byKind.set(r.kind, [...(byKind.get(r.kind) ?? []), title(r.toWorkId)]);
  return [...byKind.entries()].map(([kind, titles]) => `${PHRASES[kind]} ${titles.join(" + ")}`).join(" · ");
}

/** Builds a URL keeping the current query params, with some changed (undefined removes one). */
export function withParams(path: string, current: Record<string, string | undefined>, changes: Record<string, string | undefined>): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...current, ...changes })) if (v) params.set(k, v);
  const q = params.toString();
  return q ? `${path}?${q}` : path;
}
