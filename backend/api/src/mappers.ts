import type { UserEntryDto, WorkSummary } from "@canon/core";
import type { userEntries, works } from "@canon/db";

type WorkRow = typeof works.$inferSelect;
type EntryRow = typeof userEntries.$inferSelect;

export function toWorkSummary(w: WorkRow): WorkSummary {
  return {
    id: w.id,
    slug: w.slug,
    type: w.type,
    title: w.title,
    releaseYear: w.releaseYear,
    progressUnit: w.progressUnit,
    totalUnits: w.totalUnits,
    coverUrl: w.coverUrl,
    averageRating: w.ratingCount > 0 ? Math.round(w.ratingSum / w.ratingCount) : null,
    ratingCount: w.ratingCount,
  };
}

export function toEntryDto(e: EntryRow): UserEntryDto {
  return {
    id: e.id,
    workId: e.workId,
    status: e.status,
    rating: e.rating,
    progress: e.progress,
    updatedAt: e.updatedAt.toISOString(),
  };
}
