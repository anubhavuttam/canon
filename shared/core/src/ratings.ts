// Ratings are always stored as an integer 0–100.
// Each user picks how they see and enter them.

export type RatingScale = "stars5" | "ten" | "hundred";

/** 0–100 → value on the chosen scale (half stars for stars5). */
export function fromScore(score: number, scale: RatingScale): number {
  switch (scale) {
    case "stars5":
      return Math.round((score / 20) * 2) / 2;
    case "ten":
      return Math.round(score / 10 * 10) / 10;
    case "hundred":
      return Math.round(score);
  }
}

/** Value on the chosen scale → 0–100. */
export function toScore(value: number, scale: RatingScale): number {
  const raw = scale === "stars5" ? value * 20 : scale === "ten" ? value * 10 : value;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export function formatRating(score: number | null, scale: RatingScale = "stars5"): string {
  if (score == null) return "–";
  const v = fromScore(score, scale);
  if (scale === "stars5") return `★ ${v.toFixed(1)}`;
  if (scale === "ten") return `${v.toFixed(1)}/10`;
  return `${v}/100`;
}

export const RATING_SCALES: RatingScale[] = ["stars5", "ten", "hundred"];
export const RATING_SCALE_LABELS: Record<RatingScale, string> = {
  stars5: "5 stars",
  ten: "10 points",
  hundred: "100 points",
};

/** "4 / 5", "8 / 10", "80 / 100": a 0–100 score on the user's scale. */
export function scoreOnScale(score: number, scale: RatingScale): string {
  const max = scale === "stars5" ? 5 : scale === "ten" ? 10 : 100;
  return `${fromScore(score, scale)} / ${max}`;
}

/** "★ 4.5" for a 0–100 average shown as stars. */
export function starAverage(score: number | null): string {
  return score == null ? "–" : `★ ${(Math.round((score / 20) * 10) / 10).toFixed(1)}`;
}
