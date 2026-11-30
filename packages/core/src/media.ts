// The vocabulary shared by the database, API, web and mobile apps.
// Adding a medium = add it here, then add the value to the SQL enum (packages/db/sql).

export const MEDIA_TYPES = [
  "anime",
  "manga",
  "light_novel",
  "game",
  "movie",
  "show",
  "book",
  "comic",
] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

export const PROGRESS_UNITS = ["episode", "chapter", "volume", "issue", "hour", "page", "none"] as const;
export type ProgressUnit = (typeof PROGRESS_UNITS)[number];

/**
 * Relations read as: "<from work> is a <kind> of <to work>".
 * e.g. { from: "TLOU Season 1", kind: "adaptation", to: "The Last of Us (2013)" }
 */
export const RELATION_KINDS = [
  "adaptation",
  "sequel",
  "prequel",
  "spin_off",
  "side_story",
  "remake",
  "alternative",
] as const;
export type RelationKind = (typeof RELATION_KINDS)[number];

export const ENTRY_STATUSES = ["planned", "in_progress", "completed", "paused", "dropped"] as const;
export type EntryStatus = (typeof ENTRY_STATUSES)[number];

export const MEDIA_LABELS: Record<MediaType, string> = {
  anime: "Anime",
  manga: "Manga",
  light_novel: "Light novel",
  game: "Game",
  movie: "Film",
  show: "Series",
  book: "Book",
  comic: "Comic",
};

export const DEFAULT_UNIT: Record<MediaType, ProgressUnit> = {
  anime: "episode",
  manga: "chapter",
  light_novel: "volume",
  game: "hour",
  movie: "none",
  show: "episode",
  book: "page",
  comic: "issue",
};

export const RELATION_LABELS: Record<RelationKind, string> = {
  adaptation: "Adaptation of",
  sequel: "Sequel to",
  prequel: "Prequel to",
  spin_off: "Spin-off of",
  side_story: "Side story of",
  remake: "Remake of",
  alternative: "Alternative version of",
};

const WATCH: MediaType[] = ["anime", "movie", "show"];
const READ: MediaType[] = ["manga", "light_novel", "book", "comic"];

/** "Watching" / "Reading" / "Playing" etc., depending on the medium. */
export function statusLabel(status: EntryStatus, type: MediaType): string {
  const verb = WATCH.includes(type) ? "watch" : READ.includes(type) ? "read" : "play";
  switch (status) {
    case "planned":
      return `Plan to ${verb}`;
    case "in_progress":
      return verb === "watch" ? "Watching" : verb === "read" ? "Reading" : "Playing";
    case "completed":
      return "Completed";
    case "paused":
      return "Paused";
    case "dropped":
      return "Dropped";
  }
}

/** "9 episodes", "142 chapters", "~15 hrs", "Ongoing". */
export function describeUnits(unit: ProgressUnit, total: number | null): string {
  if (unit === "none") return "";
  if (total == null) return "Ongoing";
  if (unit === "hour") return `~${total} hrs`;
  return `${total} ${unit}${total === 1 ? "" : "s"}`;
}
