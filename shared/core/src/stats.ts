import { MEDIA_TYPES, type MediaType, type ProgressUnit } from "./media";

// Time estimates for stats and the year in review. Episodes, chapters, issues and pages are
// converted with typical lengths; games log real hours; a film counts as two hours.

const HOURS_PER_UNIT: Partial<Record<ProgressUnit, number>> = {
  hour: 1,
  issue: 0.25,
  page: 0.02,
};

export function hoursPerUnit(type: MediaType, unit: ProgressUnit): number {
  if (unit === "episode") return type === "anime" ? 0.4 : 0.8;
  if (unit === "chapter") return type === "light_novel" ? 0.3 : 0.08;
  if (unit === "volume") return type === "light_novel" ? 4 : 1;
  if (unit === "none") return type === "movie" ? 2 : 0;
  return HOURS_PER_UNIT[unit] ?? 0;
}

/** What each medium's count is measured in on the stats page. */
export const STAT_UNITS: Record<MediaType, { measure: "units" | "works"; singular: string; plural: string }> = {
  anime: { measure: "units", singular: "episode", plural: "episodes" },
  show: { measure: "units", singular: "episode", plural: "episodes" },
  manga: { measure: "units", singular: "chapter", plural: "chapters" },
  light_novel: { measure: "units", singular: "volume", plural: "volumes" },
  comic: { measure: "units", singular: "issue", plural: "issues" },
  game: { measure: "works", singular: "game", plural: "games" },
  movie: { measure: "works", singular: "film", plural: "films" },
  book: { measure: "works", singular: "book", plural: "books" },
};

export interface MediumStat {
  type: MediaType;
  count: number;
  hours: number;
}

export interface TasteInput {
  mediums: MediumStat[];
  completed: number;
  started: number;
  /** 0–100, null when nothing is rated. */
  averageRating: number | null;
  /** Franchises where the user logged two or more media. */
  crossMediumFranchises: number;
}

export interface TasteType {
  name: string;
  text: string;
}

/** A playful label for the year in review, from simple, explainable rules. */
export function tasteType(t: TasteInput): TasteType {
  const total = t.mediums.reduce((s, m) => s + m.hours, 0);
  const top = [...t.mediums].sort((a, b) => b.hours - a.hours)[0];
  const activeMedia = t.mediums.filter((m) => m.hours > 0).length;
  const completion = t.started ? t.completed / t.started : 0;
  if (t.crossMediumFranchises >= 2 && completion >= 0.6) {
    return {
      name: "The Completionist",
      text: "You finish a story in one medium, then go straight to the next version to see what changed.",
    };
  }
  if (t.crossMediumFranchises >= 1 && activeMedia >= 3) {
    return { name: "The Crossover", text: "You follow a story wherever it goes: games, shows, comics and back again." };
  }
  if (top && total > 0 && top.hours / total >= 0.6) {
    return { name: "The Devotee", text: `Most of your time went to one medium, and you know it inside out.` };
  }
  if (t.averageRating != null && t.averageRating >= 80) {
    return { name: "The Enthusiast", text: "You love what you love, and you rate it like you mean it." };
  }
  if (t.averageRating != null && t.averageRating <= 55) {
    return { name: "The Critic", text: "High standards. When you give five stars, people listen." };
  }
  return { name: "The Explorer", text: "A little of everything: you sampled stories across every shelf." };
}

export const ALL_MEDIA = MEDIA_TYPES;
