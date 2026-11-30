import { z } from "zod";
import { ENTRY_STATUSES } from "./media";

/** Body of PUT /me/entries/:workId — log, rate or update progress on a work. */
export const upsertEntryInput = z.object({
  status: z.enum(ENTRY_STATUSES),
  /** 0–100, or null to clear the rating. Omit to leave it unchanged. */
  rating: z.number().int().min(0).max(100).nullable().optional(),
  progress: z.number().int().min(0).optional(),
  review: z.string().max(10_000).optional(),
  containsSpoilers: z.boolean().optional(),
  isRewatch: z.boolean().optional(),
  startedAt: z.string().date().optional(),
  finishedAt: z.string().date().optional(),
});
export type UpsertEntryInput = z.infer<typeof upsertEntryInput>;

export const searchQuery = z.object({
  q: z.string().trim().min(1).max(200),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
