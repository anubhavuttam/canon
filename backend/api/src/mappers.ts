import { asc, eq, inArray } from "drizzle-orm";
import {
  MEDIA_LABELS,
  mediumVerb,
  repeatLabel,
  type DiaryEntryDto,
  type OrderSummary,
  type UserEntryDto,
  type UserSummary,
  type WorkSummary,
} from "@canon/core";
import { viewingOrderSteps, works, type Db, type logEvents, type userEntries, type users, type viewingOrders } from "@canon/db";

type WorkRow = typeof works.$inferSelect;
type EntryRow = typeof userEntries.$inferSelect;
type OrderRow = typeof viewingOrders.$inferSelect;
type UserRow = typeof users.$inferSelect;
type EventRow = typeof logEvents.$inferSelect;

export function toWorkSummary(w: WorkRow): WorkSummary {
  return {
    id: w.id,
    slug: w.slug,
    type: w.type,
    title: w.title,
    releaseYear: w.releaseYear ?? (w.releaseDate ? Number(w.releaseDate.slice(0, 4)) : null),
    releaseDate: w.releaseDate,
    releaseDatePrecision: w.releaseDatePrecision,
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
    platform: e.platform,
    fullCompletion: e.fullCompletion,
    updatedAt: e.updatedAt.toISOString(),
  };
}

const AVATAR_COLORS = ["#0F7B74", "#4A48C9", "#a5612f", "#C1273F", "#2e3a5c", "#008300", "#6250d6", "#2a78d6"];

/** A stable colour per user when they haven't picked one. */
export function avatarColorFor(username: string): string {
  let h = 0;
  for (let i = 0; i < username.length; i++) h = (h * 31 + username.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length]!;
}

/** Public fields only: role, settings and anything private never leave the API. */
export function toUserSummary(u: Pick<UserRow, "id" | "username" | "displayName" | "avatarColor">): UserSummary {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatarColor: u.avatarColor ?? avatarColorFor(u.username),
  };
}

export function toOrderSummary(o: OrderRow): OrderSummary {
  return {
    id: o.id,
    slug: o.slug,
    kind: o.kind,
    status: o.status,
    title: o.title,
    source: o.source,
    sourceUrl: o.sourceUrl,
    revision: o.revision,
  };
}

export type StepWithWork = { step: typeof viewingOrderSteps.$inferSelect; work: WorkRow };

/** Steps (with their works) for several orders in one query, grouped by order id, in position order. */
export async function loadSteps(db: Db, orderIds: string[]): Promise<Map<string, StepWithWork[]>> {
  const byOrder = new Map<string, StepWithWork[]>();
  if (!orderIds.length) return byOrder;
  const rows = await db
    .select({ step: viewingOrderSteps, work: works })
    .from(viewingOrderSteps)
    .innerJoin(works, eq(works.id, viewingOrderSteps.workId))
    .where(inArray(viewingOrderSteps.orderId, orderIds))
    .orderBy(asc(viewingOrderSteps.orderId), asc(viewingOrderSteps.position));
  for (const row of rows) {
    const list = byOrder.get(row.step.orderId) ?? [];
    list.push(row);
    byOrder.set(row.step.orderId, list);
  }
  return byOrder;
}

// ---- Describing a diary entry ----

export interface LogFacts {
  status: EntryRow["status"] | null;
  progress: number | null;
  progressDelta: number;
  isRewatch: boolean;
  platform: string | null;
  review: string | null;
  rating: number | null;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (unit: string, n: number) => `${unit}${n === 1 ? "" : "s"}`;

/** "Episode 5", "Chapters 112–115", "18 h played", "Finished". No medium suffix. */
export function describeProgress(work: WorkRow, log: LogFacts): string {
  const progress = log.progress ?? 0;
  const delta = log.progressDelta;
  if (log.isRewatch) return repeatLabel(work.type);
  if (work.progressUnit === "hour") {
    const parts = [progress ? `${progress} h played` : ""];
    if (log.platform) parts.push(log.platform);
    if (log.status === "completed") parts.push("Finished");
    return parts.filter(Boolean).join(" · ") || "Started";
  }
  if (work.progressUnit === "none") {
    if (log.status === "completed") return mediumVerb(work.type) === "watch" ? "Watched" : "Finished";
    if (log.status === "planned") return `Plan to ${mediumVerb(work.type)}`;
    return cap(log.status?.replace("_", " ") ?? "Logged");
  }
  const unit = work.progressUnit;
  if (log.status === "completed" && (delta <= 0 || progress === work.totalUnits)) {
    return work.totalUnits ? `Finished · ${work.totalUnits} ${plural(unit, work.totalUnits)}` : "Finished";
  }
  if (delta > 1) return `${cap(plural(unit, 2))} ${progress - delta + 1}–${progress}`;
  if (progress > 0) return `${cap(unit)} ${progress}`;
  if (log.status === "planned") return `Plan to ${mediumVerb(work.type)}`;
  return "Started";
}

export function describeLog(work: WorkRow, log: LogFacts): string {
  return `${describeProgress(work, log)} · ${MEDIA_LABELS[work.type]}`;
}

/** The verb phrase in "<user> <action> <work>". */
export function feedAction(work: WorkRow, log: LogFacts): string {
  const verb = mediumVerb(work.type);
  if (log.review) return "reviewed";
  if (log.isRewatch) return { watch: "rewatched", read: "reread", play: "replayed" }[verb];
  switch (log.status) {
    case "completed":
      return verb === "watch" && work.progressUnit === "none" ? "watched" : "finished";
    case "planned":
      return `wants to ${verb}`;
    case "dropped":
      return "dropped";
    case "paused":
      return "paused";
    default:
      break;
  }
  const unit = work.progressUnit;
  if (unit !== "none" && unit !== "hour" && log.progressDelta > 1) return `logged ${log.progressDelta} ${plural(unit, 2)} of`;
  if (unit === "hour" && log.progressDelta > 0) return `played ${log.progressDelta} h of`;
  if (unit !== "none" && log.progressDelta === 1) return `logged ${unit} ${log.progress} of`;
  if (log.rating != null) return "rated";
  return { watch: "started watching", read: "started reading", play: "started playing" }[verb];
}

/** One line of someone's diary. */
export function diaryEntry(ev: EventRow, work: WorkRow): DiaryEntryDto {
  return {
    id: ev.id,
    loggedOn: ev.loggedOn,
    work: toWorkSummary(work),
    what: describeLog(work, {
      status: ev.status,
      progress: ev.progress,
      progressDelta: ev.progressDelta,
      isRewatch: ev.isRewatch,
      platform: ev.platform,
      review: ev.review,
      rating: ev.rating,
    }),
    rating: ev.rating,
    isRewatch: ev.isRewatch,
    review: ev.review,
    containsSpoilers: ev.containsSpoilers,
    shared: ev.shared,
  };
}
