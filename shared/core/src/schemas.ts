import { z } from "zod";
import { DATE_PRECISIONS, ENTRY_STATUSES, MEDIA_TYPES, ORDER_KINDS } from "./media";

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
  /** The diary date (defaults to today). */
  loggedOn: z.string().date().optional(),
  platform: z.string().trim().max(40).nullable().optional(),
  /** Games: "100% complete". */
  fullCompletion: z.boolean().optional(),
  /** false = private diary entry, kept out of followers' feeds. Defaults to true. */
  shared: z.boolean().optional(),
});
export type UpsertEntryInput = z.infer<typeof upsertEntryInput>;

export const searchQuery = z.object({
  q: z.string().trim().min(1).max(200),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

/** GET /franchises/:slug?order=… */
export const franchiseQuery = z.object({
  order: z.enum(ORDER_KINDS).optional(),
  /** "all" returns every review instead of the latest few. */
  reviews: z.enum(["all"]).optional(),
});

/** PUT /me/franchises/:slug/follow — follow a franchise, optionally choosing which order drives Up next. */
export const followFranchiseInput = z.object({
  /** Null = default (chronological when published, release otherwise). */
  preferredOrder: z.enum(ORDER_KINDS).nullable().optional(),
});
export type FollowFranchiseInput = z.infer<typeof followFranchiseInput>;

/** PATCH /me */
export const updateMeInput = z.object({
  displayName: z.string().trim().min(1).max(80).nullable().optional(),
  bio: z.string().trim().max(300).nullable().optional(),
  spoilerSafe: z.boolean().optional(),
  ratingScale: z.enum(["stars5", "ten", "hundred"]).optional(),
});
export type UpdateMeInput = z.infer<typeof updateMeInput>;

/** DELETE /me — the password is required when the account has one (128 is Better Auth's maximum). */
export const deleteAccountInput = z.object({
  password: z.string().max(128).optional(),
});
export type DeleteAccountInput = z.infer<typeof deleteAccountInput>;

// ---- Editor tools ----

/** PUT /editor/orders/:id/steps — replace an order's steps (saved as a new revision). */
export const replaceOrderStepsInput = z.object({
  steps: z
    .array(
      z.object({
        workId: z.string().uuid(),
        note: z.string().max(2_000).nullable().optional(),
        noteSpoiler: z.boolean().optional(),
      }),
    )
    .max(500),
  summary: z.string().trim().min(1).max(500),
});
export type ReplaceOrderStepsInput = z.infer<typeof replaceOrderStepsInput>;

/** POST /editor/orders/:id/status — publish (approve), hide, or send back to draft. */
export const setOrderStatusInput = z.object({
  status: z.enum(["draft", "published", "hidden"]),
  summary: z.string().trim().max(500).optional(),
});
export type SetOrderStatusInput = z.infer<typeof setOrderStatusInput>;

/** POST /editor/orders/:id/rollback */
export const rollbackOrderInput = z.object({ revision: z.number().int().min(1) });

/** PATCH /editor/works/:id — fix a release date. */
export const updateWorkDateInput = z
  .object({
    releaseDate: z.string().date().nullable(),
    releaseDatePrecision: z.enum(DATE_PRECISIONS).nullable(),
  })
  .refine((v) => (v.releaseDate == null) === (v.releaseDatePrecision == null), {
    message: "releaseDate and releaseDatePrecision are set or cleared together",
  });
export type UpdateWorkDateInput = z.infer<typeof updateWorkDateInput>;

/** PUT /editor/franchises/:slug/positions — tie-break order for works released on the same day. */
export const setFranchisePositionsInput = z.object({ workIds: z.array(z.string().uuid()).min(1).max(1_000) });
export type SetFranchisePositionsInput = z.infer<typeof setFranchisePositionsInput>;

// ---- Social ----

/** PUT /me/favourites: the favourite four, in order. */
export const setFavouritesInput = z.object({ workIds: z.array(z.string().uuid()).max(4) });
export type SetFavouritesInput = z.infer<typeof setFavouritesInput>;

/** GET /feed */
export const feedQuery = z.object({
  /** "following": people you follow (never you). "mine": your own logs and lists, private ones included. */
  scope: z.enum(["following", "mine"]).default("following"),
  medium: z.enum(MEDIA_TYPES).optional(),
  /** Cursor from the previous page: `nextCursor` as returned, treated as opaque. */
  before: z.string().regex(/^\d{1,19}_[0-9a-f-]{36}$/i, "Invalid cursor").optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const commentInput = z.object({ body: z.string().trim().min(1).max(2_000) });
export type CommentInput = z.infer<typeof commentInput>;

/** GET /users/:username/diary: newest first, a page at a time. */
export const diaryQuery = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

/** PATCH /me/logs/:id: fix one diary entry. Status, progress and rating belong to the work's entry, not here. */
export const updateLogInput = z
  .object({
    loggedOn: z.string().date(),
    /** Empty or null clears the review. */
    review: z.string().max(10_000).nullable(),
    containsSpoilers: z.boolean(),
    isRewatch: z.boolean(),
    /** false = private, kept out of followers' feeds. */
    shared: z.boolean(),
  })
  .partial();
export type UpdateLogInput = z.infer<typeof updateLogInput>;

/** GET /users/:username/stats */
export const statsQuery = z.object({
  range: z.enum(["year", "all"]).default("year"),
  year: z.coerce.number().int().min(1970).max(3000).optional(),
});

/** GET /search: works, franchises and people in one box. */
export const searchAllQuery = z.object({
  q: z.string().trim().min(1).max(200),
  medium: z.enum(MEDIA_TYPES).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

/** GET /people: find someone by username or display name. A leading "@" is ignored. */
export const peopleQuery = z.object({
  q: z
    .string()
    .trim()
    .transform((s) => s.replace(/^@+/, "").trim())
    .pipe(z.string().min(1).max(64)),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

/** POST /me/lists */
export const createListInput = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1_000).nullable().optional(),
  workIds: z.array(z.string().uuid()).max(500),
});
export type CreateListInput = z.infer<typeof createListInput>;
