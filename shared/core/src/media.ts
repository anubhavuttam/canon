// The vocabulary shared by the database, API, web and mobile apps.
// Adding a medium = add it here, then add the value to the SQL enum (backend/db/sql).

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
  if (total == null) return unit === "page" || unit === "hour" ? "" : "Ongoing";
  if (unit === "hour") return `~${total} hrs`;
  return `${total} ${unit}${total === 1 ? "" : "s"}`;
}

/** How much of a release date is known. Year-only dates are stored as YYYY-01-01. */
export const DATE_PRECISIONS = ["day", "month", "year"] as const;
export type DatePrecision = (typeof DATE_PRECISIONS)[number];

/** Phase 1 orders. Recommended and community orders arrive in later phases. */
export const ORDER_KINDS = ["release", "chronological"] as const;
export type OrderKind = (typeof ORDER_KINDS)[number];

export const ORDER_STATUSES = ["draft", "published", "hidden"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_LABELS: Record<OrderKind, string> = {
  release: "Release order",
  chronological: "Chronological order",
};

export const USER_ROLES = ["member", "editor", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "14 Jun 2013", "Jun 2013", "2013" or "Date unknown", depending on how much is known. */
export function formatReleaseDate(date: string | null, precision: DatePrecision | null): string {
  if (!date) return "Date unknown";
  const [y, m, d] = date.split("-").map(Number);
  if (!y) return "Date unknown";
  if (precision === "year" || !m) return String(y);
  const month = MONTHS[m - 1] ?? "";
  if (precision === "month" || !d) return `${month} ${y}`;
  return `${d} ${month} ${y}`;
}

/** "4 / 9 episodes", "120 / 300 pages", "3 hrs". Empty for units that can't be partly done. */
export function describeProgress(unit: ProgressUnit, progress: number, total: number | null): string {
  if (unit === "none") return "";
  const plural = (n: number) => `${unit}${n === 1 ? "" : "s"}`;
  if (unit === "hour") return total ? `${progress} / ~${total} hrs` : `${progress} hrs`;
  return total ? `${progress} / ${total} ${plural(total)}` : `${progress} ${plural(progress)}`;
}

/** Plural labels for navigation and filters. */
export const MEDIA_PLURALS: Record<MediaType, string> = {
  anime: "Anime",
  manga: "Manga",
  light_novel: "Light novels",
  game: "Games",
  movie: "Films",
  show: "Series",
  book: "Books",
  comic: "Comics",
};

/** One colour per medium, used for chips, dots and the "where your time went" bar. */
export const MEDIA_COLORS: Record<MediaType, string> = {
  anime: "#2a78d6",
  manga: "#eb6834",
  light_novel: "#0f7b74",
  game: "#1baf7a",
  show: "#eda100",
  movie: "#e87ba4",
  book: "#008300",
  comic: "#6250d6",
};

/** 24×24 stroke icon paths for the medium navigation. */
export const MEDIA_ICONS: Record<MediaType | "all", string> = {
  all: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  anime: "M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z",
  manga: "M3 5h7a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H3zM21 5h-7a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h7z",
  light_novel: "M6 3h10l3 3v15H6zM9 8h7M9 12h7M9 16h4",
  game: "M6 9h12a4 4 0 0 1 0 8c-2 0-3-2-6-2s-4 2-6 2a4 4 0 0 1 0-8zM8 11v4M6 13h4M16 12h.01M18 14h.01",
  show: "M3 6h18v12H3zM8 21h8M9 3l3 3 3-3",
  movie: "M4 4h16v16H4zM8 4v16M16 4v16M4 9h4M4 15h4M16 9h4M16 15h4",
  book: "M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12",
  comic: "M4 4h16v12H9l-5 4z",
};

/** Muted placeholder cover colour derived from the slug, until licensed covers are loaded. */
export function coverColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return `hsl(${h % 360} 24% 27%)`;
}

export type MediumVerb = "watch" | "read" | "play";
export function mediumVerb(type: MediaType): MediumVerb {
  return WATCH.includes(type) ? "watch" : READ.includes(type) ? "read" : "play";
}

/** "Watched on", "Read on", "Played on". */
export function loggedOnLabel(type: MediaType): string {
  return { watch: "Watched on", read: "Read on", play: "Played on" }[mediumVerb(type)];
}

/** "Rewatch", "Reread", "Replay". */
export function repeatLabel(type: MediaType): string {
  return { watch: "Rewatch", read: "Reread", play: "Replay" }[mediumVerb(type)];
}

/** "Episodes watched", "Chapters read", "Hours played"… */
export function progressLabel(unit: ProgressUnit, type: MediaType): string {
  const verb = { watch: "watched", read: "read", play: "played" }[mediumVerb(type)];
  if (unit === "none") return "";
  const noun = unit === "hour" ? "Hours" : `${unit[0]!.toUpperCase()}${unit.slice(1)}s`;
  return `${noun} ${verb}`;
}

export interface StatusChoice {
  status: EntryStatus;
  label: string;
  /** Games only: "100% complete" is completed plus this flag. */
  fullCompletion?: boolean;
}

/** Status choices offered in the log dialog, in display order, labelled for the medium. */
export function statusChoices(type: MediaType): StatusChoice[] {
  if (type === "game") {
    return [
      { status: "in_progress", label: "Playing" },
      { status: "completed", label: "Finished story" },
      { status: "completed", label: "100% complete", fullCompletion: true },
      { status: "planned", label: "Plan to play" },
      { status: "paused", label: "Paused" },
      { status: "dropped", label: "Dropped" },
    ];
  }
  return [
    { status: "in_progress", label: statusLabel("in_progress", type) },
    { status: "completed", label: "Completed" },
    { status: "planned", label: statusLabel("planned", type) },
    { status: "paused", label: mediumVerb(type) === "read" ? "On hold" : "Paused" },
    { status: "dropped", label: "Dropped" },
  ];
}
