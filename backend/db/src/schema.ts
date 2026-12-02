import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgSchema,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { uuidv7 } from "uuidv7";
import {
  DATE_PRECISIONS,
  ENTRY_STATUSES,
  MEDIA_TYPES,
  ORDER_KINDS,
  ORDER_STATUSES,
  PROGRESS_UNITS,
  RELATION_KINDS,
  USER_ROLES,
} from "@canon/core";

// Mirrors sql/*.sql. IDs are UUIDv7: time-ordered, shard-friendly, not guessable.

export const mediaType = pgEnum("media_type", MEDIA_TYPES);
export const progressUnit = pgEnum("progress_unit", PROGRESS_UNITS);
export const relationKind = pgEnum("relation_kind", RELATION_KINDS);
export const entryStatus = pgEnum("entry_status", ENTRY_STATUSES);
export const datePrecision = pgEnum("date_precision", DATE_PRECISIONS);
export const orderKind = pgEnum("order_kind", ORDER_KINDS);
export const orderStatus = pgEnum("order_status", ORDER_STATUSES);
export const userRole = pgEnum("user_role", USER_ROLES);

const id = () =>
  uuid("id")
    .primaryKey()
    .$defaultFn(() => uuidv7());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: id(),
  username: text("username").notNull().unique(),
  displayName: text("display_name"),
  role: userRole("role").notNull().default("member"),
  spoilerSafe: boolean("spoiler_safe").notNull().default(true),
  bio: text("bio"),
  avatarColor: text("avatar_color"),
  ratingScale: text("rating_scale").$type<"stars5" | "ten" | "hundred">().notNull().default("stars5"),
  // Sign-in (Better Auth; see sql/0003_auth.sql). Property names are the ones Better Auth expects.
  email: text("email").unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  displayUsername: text("display_username"),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Better Auth tables. Sessions live in Postgres, so signing out or deleting a user ends them at once.
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const userRef = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: id(),
    userId: userRef(),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("auth_sessions_user").on(t.userId)],
);

export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: id(),
    userId: userRef(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    idToken: text("id_token"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [unique().on(t.providerId, t.accountId), index("auth_accounts_user").on(t.userId)],
);

export const authVerifications = pgTable(
  "auth_verifications",
  {
    id: id(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("auth_verifications_identifier").on(t.identifier)],
);

export type FranchiseHighlight = { icon: string; title: string; text: string };
export type AdaptationMap = {
  intro: string;
  rows: { label: string; segments: { label: string; size: number; tone: string }[] }[];
  callout?: { lead: string; text: string };
};

export const franchises = pgTable("franchises", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  tagline: text("tagline"),
  createdBy: text("created_by"),
  highlights: jsonb("highlights").$type<FranchiseHighlight[]>().notNull().default([]),
  contentNotes: jsonb("content_notes").$type<string[]>().notNull().default([]),
  adaptationMap: jsonb("adaptation_map").$type<AdaptationMap | null>(),
  createdAt: createdAt(),
});

export const works = pgTable("works", {
  id: id(),
  slug: text("slug").notNull().unique(),
  type: mediaType("type").notNull(),
  title: text("title").notNull(),
  synopsis: text("synopsis"),
  releaseYear: integer("release_year"),
  /** First release anywhere. Year-only dates are stored as YYYY-01-01 with precision "year". */
  releaseDate: date("release_date"),
  releaseDatePrecision: datePrecision("release_date_precision"),
  progressUnit: progressUnit("progress_unit").notNull(),
  totalUnits: integer("total_units"),
  coverUrl: text("cover_url"),
  // Pre-computed by the outbox processor; never average millions of rows per request.
  ratingSum: bigint("rating_sum", { mode: "number" }).notNull().default(0),
  ratingCount: integer("rating_count").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const franchiseWorks = pgTable(
  "franchise_works",
  {
    franchiseId: uuid("franchise_id")
      .notNull()
      .references(() => franchises.id, { onDelete: "cascade" }),
    workId: uuid("work_id")
      .notNull()
      .references(() => works.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.franchiseId, t.workId] }), index("franchise_works_work").on(t.workId)],
);

export const workTitles = pgTable(
  "work_titles",
  {
    id: id(),
    workId: uuid("work_id")
      .notNull()
      .references(() => works.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    language: text("language"),
    isPrimary: boolean("is_primary").notNull().default(false),
  },
  (t) => [index("work_titles_work").on(t.workId)],
);

export const externalIds = pgTable(
  "external_ids",
  {
    workId: uuid("work_id")
      .notNull()
      .references(() => works.id, { onDelete: "cascade" }),
    source: text("source").notNull(), // "anilist" | "mal" | "igdb" | "tmdb" | …
    externalId: text("external_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.source, t.externalId] }), index("external_ids_work").on(t.workId)],
);

export const workRelations = pgTable(
  "work_relations",
  {
    fromWorkId: uuid("from_work_id")
      .notNull()
      .references(() => works.id, { onDelete: "cascade" }),
    toWorkId: uuid("to_work_id")
      .notNull()
      .references(() => works.id, { onDelete: "cascade" }),
    kind: relationKind("kind").notNull(),
  },
  (t) => [primaryKey({ columns: [t.fromWorkId, t.toWorkId, t.kind] }), index("work_relations_to").on(t.toWorkId)],
);

export const userEntries = pgTable(
  "user_entries",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    workId: uuid("work_id")
      .notNull()
      .references(() => works.id, { onDelete: "cascade" }),
    status: entryStatus("status").notNull(),
    rating: smallint("rating"),
    progress: integer("progress").notNull().default(0),
    startedAt: date("started_at"),
    finishedAt: date("finished_at"),
    platform: text("platform"),
    fullCompletion: boolean("full_completion").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique().on(t.userId, t.workId), index("user_entries_work").on(t.workId)],
);

export const logEvents = pgTable(
  "log_events",
  {
    id: id(),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => userEntries.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    workId: uuid("work_id")
      .notNull()
      .references(() => works.id, { onDelete: "cascade" }),
    loggedOn: date("logged_on").notNull().defaultNow(),
    rating: smallint("rating"),
    review: text("review"),
    containsSpoilers: boolean("contains_spoilers").notNull().default(false),
    isRewatch: boolean("is_rewatch").notNull().default(false),
    progressDelta: integer("progress_delta").notNull().default(0),
    /** State after this log. */
    status: entryStatus("status"),
    progress: integer("progress"),
    platform: text("platform"),
    /** false = private diary entry, never in anyone else's feed. */
    shared: boolean("shared").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    index("log_events_user_created").on(t.userId, t.createdAt),
    index("log_events_work_created").on(t.workId, t.createdAt),
  ],
);

export const follows = pgTable(
  "follows",
  {
    followerId: uuid("follower_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    followeeId: uuid("followee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.followerId, t.followeeId] }), index("follows_followee").on(t.followeeId)],
);

export const outboxEvents = pgTable("outbox_events", {
  id: id(),
  type: text("type").notNull(),
  payload: jsonb("payload").notNull(),
  createdAt: createdAt(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
  /** Failed tries so far, and what the last one said. See MAX_ATTEMPTS in outbox.ts. */
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
});

export const viewingOrders = pgTable(
  "viewing_orders",
  {
    id: id(),
    franchiseId: uuid("franchise_id")
      .notNull()
      .references(() => franchises.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    kind: orderKind("kind").notNull(),
    status: orderStatus("status").notNull().default("draft"),
    title: text("title").notNull(),
    source: text("source").notNull(),
    sourceUrl: text("source_url"),
    revision: integer("revision").notNull().default(1),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique().on(t.franchiseId, t.slug)],
);

export const viewingOrderSteps = pgTable(
  "viewing_order_steps",
  {
    id: id(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => viewingOrders.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    workId: uuid("work_id")
      .notNull()
      .references(() => works.id, { onDelete: "cascade" }),
    note: text("note"),
    noteSpoiler: boolean("note_spoiler").notNull().default(false),
    placedBy: text("placed_by").notNull(),
  },
  (t) => [
    unique().on(t.orderId, t.position),
    unique().on(t.orderId, t.workId),
    index("viewing_order_steps_work").on(t.workId),
  ],
);

export const viewingOrderRevisions = pgTable(
  "viewing_order_revisions",
  {
    orderId: uuid("order_id")
      .notNull()
      .references(() => viewingOrders.id, { onDelete: "cascade" }),
    revision: integer("revision").notNull(),
    snapshot: jsonb("snapshot").notNull(),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    summary: text("summary"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.revision] })],
);

export const franchiseFollows = pgTable(
  "franchise_follows",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    franchiseId: uuid("franchise_id")
      .notNull()
      .references(() => franchises.id, { onDelete: "cascade" }),
    /** Null = default: chronological when published, release otherwise. */
    preferredOrder: orderKind("preferred_order"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.franchiseId] }), index("franchise_follows_franchise").on(t.franchiseId)],
);

export const catalogueRevisions = pgTable(
  "catalogue_revisions",
  {
    id: id(),
    entity: text("entity").notNull(),
    entityId: text("entity_id").notNull(),
    before: jsonb("before").notNull(),
    after: jsonb("after").notNull(),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("catalogue_revisions_entity").on(t.entity, t.entityId, t.createdAt)],
);

export const logLikes = pgTable(
  "log_likes",
  {
    logEventId: uuid("log_event_id")
      .notNull()
      .references(() => logEvents.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.logEventId, t.userId] })],
);

export const logComments = pgTable(
  "log_comments",
  {
    id: id(),
    logEventId: uuid("log_event_id")
      .notNull()
      .references(() => logEvents.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("log_comments_event").on(t.logEventId, t.createdAt)],
);

export const userFavourites = pgTable(
  "user_favourites",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    position: smallint("position").notNull(),
    workId: uuid("work_id")
      .notNull()
      .references(() => works.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.position] })],
);

export const lists = pgTable(
  "lists",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    createdAt: createdAt(),
  },
  (t) => [index("lists_user").on(t.userId, t.createdAt)],
);

export const listItems = pgTable(
  "list_items",
  {
    listId: uuid("list_id")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
    workId: uuid("work_id")
      .notNull()
      .references(() => works.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
  },
  (t) => [primaryKey({ columns: [t.listId, t.workId] }), index("list_items_work").on(t.workId)],
);

// ---- Catalogue imports (sql/0004_catalogue_import.sql) ----

/** Where each imported work or franchise came from, so any source can be removed or relicensed later. */
export const catalogueSources = pgTable(
  "catalogue_sources",
  {
    entity: text("entity").$type<"work" | "franchise">().notNull(),
    entityId: uuid("entity_id").notNull(),
    source: text("source").notNull(),
    sourceId: text("source_id").notNull(),
    licence: text("licence").notNull(),
    fields: jsonb("fields").$type<string[]>().notNull().default([]),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
    runId: text("run_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.entity, t.entityId, t.source, t.sourceId] }),
    index("catalogue_sources_source").on(t.source, t.sourceId),
    index("catalogue_sources_run").on(t.runId),
  ],
);

/** data-engineering writes only here; promotion copies checked rows into the product tables. */
export const staging = pgSchema("staging");

export const catalogueRuns = staging.table("catalogue_runs", {
  runId: text("run_id").primaryKey(),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull(),
  bundle: jsonb("bundle").notNull(),
  report: jsonb("report").$type<Record<string, unknown>>().notNull().default({}),
  status: text("status").$type<"staged" | "promoted">().notNull().default("staged"),
  result: jsonb("result"),
  stagedAt: timestamp("staged_at", { withTimezone: true }).notNull().defaultNow(),
  promotedAt: timestamp("promoted_at", { withTimezone: true }),
});
