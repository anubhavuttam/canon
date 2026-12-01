import type { EntryStatus, OrderKind, ProgressUnit } from "./media";

// How far a user is through a work and through a franchise's order.
// Shared by the API (Up next, franchise pages) and the apps, so every screen agrees.

export type WorkState = "done" | "in_progress" | "dropped" | "not_started";

export interface ProgressWork {
  id: string;
  progressUnit: ProgressUnit;
  totalUnits: number | null;
}

export interface ProgressEntry {
  workId: string;
  status: EntryStatus;
  progress: number;
}

/**
 * - completed, or progress reached the total → done
 * - dropped → dropped (neither done nor up next)
 * - in progress / paused, or some progress logged → in_progress (shows "4 / 9", not a tick)
 * - planned or no entry → not_started
 */
export function workState(work: ProgressWork, entry: ProgressEntry | undefined): WorkState {
  if (!entry) return "not_started";
  if (entry.status === "completed") return "done";
  if (entry.status === "dropped") return "dropped";
  if (work.totalUnits != null && work.totalUnits > 0 && entry.progress >= work.totalUnits) return "done";
  if (entry.status === "in_progress" || entry.status === "paused" || entry.progress > 0) return "in_progress";
  return "not_started";
}

export interface OrderProgress {
  /** Steps that are done. */
  done: number;
  /** Steps in the order. */
  total: number;
  /** Index of the first step that is neither done nor dropped; null when everything is finished. */
  nextIndex: number | null;
  states: WorkState[];
}

/** Progress through an ordered list of works. A work in two franchises counts in both. */
export function orderProgress(steps: ProgressWork[], entries: Iterable<ProgressEntry>): OrderProgress {
  const byWork = new Map<string, ProgressEntry>();
  for (const e of entries) byWork.set(e.workId, e);
  const states = steps.map((w) => workState(w, byWork.get(w.id)));
  const done = states.filter((s) => s === "done").length;
  const next = states.findIndex((s) => s === "not_started" || s === "in_progress");
  return { done, total: steps.length, nextIndex: next === -1 ? null : next, states };
}

/**
 * Which order a franchise page shows: the one asked for if it exists, then the user's
 * followed preference, then chronological when published, then release.
 */
export function pickOrder(
  available: readonly OrderKind[],
  requested?: OrderKind | null,
  preferred?: OrderKind | null,
): OrderKind | null {
  for (const kind of [requested, preferred, "chronological", "release"] as const) {
    if (kind && available.includes(kind)) return kind;
  }
  return null;
}

/**
 * Fills in what the user didn't say: reaching the total completes the work, and marking it
 * completed fills the progress. Progress beyond a known total is clamped.
 */
export function normalizeEntry(
  work: Pick<ProgressWork, "progressUnit" | "totalUnits">,
  input: { status: EntryStatus; progress?: number },
): { status: EntryStatus; progress?: number } {
  const total = work.progressUnit === "none" ? null : work.totalUnits;
  let { status, progress } = input;
  if (total != null && progress != null && progress > total) progress = total;
  if (status === "completed" && total != null && progress == null) progress = total;
  if (status === "in_progress" && total != null && total > 0 && progress != null && progress >= total) {
    status = "completed";
  }
  return progress === undefined ? { status } : { status, progress };
}
