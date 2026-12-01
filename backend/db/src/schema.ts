import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { uuidv7 } from "uuidv7";
import { ENTRY_STATUSES, MEDIA_TYPES, PROGRESS_UNITS, RELATION_KINDS } from "@canon/core";

// Mirrors sql/0000_init.sql. IDs are UUIDv7: time-ordered, shard-friendly, not guessable.

export const mediaType = pgEnum("media_type", MEDIA_TYPES);
export const progressUnit = pgEnum("progress_unit", PROGRESS_UNITS);
export const relationKind = pgEnum("relation_kind", RELATION_KINDS);
export const entryStatus = pgEnum("entry_status", ENTRY_STATUSES);

const id = () =>
  uuid("id")
    .primaryKey()
    .$defaultFn(() => uuidv7());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: id(),
  username: text("username").notNull().unique(),
  displayName: text("display_name"),
  createdAt: createdAt(),
});

export const franchises = pgTable("franchises", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  createdAt: createdAt(),
});

export const works = pgTable("works", {
  id: id(),
  slug: text("slug").notNull().unique(),
  type: mediaType("type").notNull(),
  title: text("title").notNull(),
  synopsis: text("synopsis"),
  releaseYear: integer("release_year"),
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
});
