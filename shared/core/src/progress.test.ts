import { describe, expect, it } from "vitest";
import { describeProgress, formatReleaseDate } from "./media";
import { normalizeEntry, orderProgress, pickOrder, workState, type ProgressWork } from "./progress";

const show: ProgressWork = { id: "show", progressUnit: "episode", totalUnits: 9 };
const film: ProgressWork = { id: "film", progressUnit: "none", totalUnits: null };
const manga: ProgressWork = { id: "manga", progressUnit: "chapter", totalUnits: null }; // ongoing

describe("workState", () => {
  it("is not started without an entry or when only planned", () => {
    expect(workState(show, undefined)).toBe("not_started");
    expect(workState(show, { workId: "show", status: "planned", progress: 0 })).toBe("not_started");
  });

  it("keeps partial progress as in progress, not a tick", () => {
    expect(workState(show, { workId: "show", status: "in_progress", progress: 4 })).toBe("in_progress");
    expect(workState(show, { workId: "show", status: "paused", progress: 4 })).toBe("in_progress");
    expect(workState(show, { workId: "show", status: "planned", progress: 2 })).toBe("in_progress");
  });

  it("is done when completed or when progress reaches the total", () => {
    expect(workState(film, { workId: "film", status: "completed", progress: 0 })).toBe("done");
    expect(workState(show, { workId: "show", status: "in_progress", progress: 9 })).toBe("done");
  });

  it("never auto-completes an ongoing work with no known total", () => {
    expect(workState(manga, { workId: "manga", status: "in_progress", progress: 1100 })).toBe("in_progress");
  });

  it("treats dropped separately", () => {
    expect(workState(show, { workId: "show", status: "dropped", progress: 3 })).toBe("dropped");
  });
});

describe("orderProgress", () => {
  const a: ProgressWork = { id: "a", progressUnit: "none", totalUnits: null };
  const b: ProgressWork = { id: "b", progressUnit: "episode", totalUnits: 9 };
  const c: ProgressWork = { id: "c", progressUnit: "hour", totalUnits: 20 };
  const d: ProgressWork = { id: "d", progressUnit: "issue", totalUnits: 4 };

  it("counts done steps and finds the first unfinished one", () => {
    const p = orderProgress([a, b, c], [
      { workId: "a", status: "completed", progress: 0 },
      { workId: "b", status: "in_progress", progress: 4 },
    ]);
    expect(p.done).toBe(1);
    expect(p.total).toBe(3);
    expect(p.nextIndex).toBe(1);
    expect(p.states).toEqual(["done", "in_progress", "not_started"]);
  });

  it("skips dropped works when picking what's next", () => {
    const p = orderProgress([a, b, c], [
      { workId: "a", status: "completed", progress: 0 },
      { workId: "b", status: "dropped", progress: 2 },
    ]);
    expect(p.nextIndex).toBe(2);
    expect(p.done).toBe(1);
  });

  it("returns null next when everything is finished", () => {
    const p = orderProgress([a, d], [
      { workId: "a", status: "completed", progress: 0 },
      { workId: "d", status: "in_progress", progress: 4 },
    ]);
    expect(p).toMatchObject({ done: 2, total: 2, nextIndex: null });
  });

  it("follows the order given, not the entry order", () => {
    const entries = [{ workId: "c", status: "completed" as const, progress: 20 }];
    expect(orderProgress([a, b, c], entries).nextIndex).toBe(0);
    expect(orderProgress([c, a, b], entries).nextIndex).toBe(1);
  });

  it("handles an empty order", () => {
    expect(orderProgress([], [])).toMatchObject({ done: 0, total: 0, nextIndex: null });
  });
});

describe("pickOrder", () => {
  it("prefers the requested order, then the followed preference, then chronological, then release", () => {
    expect(pickOrder(["release", "chronological"], "release", "chronological")).toBe("release");
    expect(pickOrder(["release", "chronological"], undefined, "release")).toBe("release");
    expect(pickOrder(["release", "chronological"])).toBe("chronological");
    expect(pickOrder(["release"])).toBe("release");
    expect(pickOrder(["release"], "chronological")).toBe("release");
    expect(pickOrder([])).toBeNull();
  });
});

describe("normalizeEntry", () => {
  it("completes a work when progress reaches the total", () => {
    expect(normalizeEntry(show, { status: "in_progress", progress: 9 })).toEqual({ status: "completed", progress: 9 });
  });

  it("fills progress when marked completed", () => {
    expect(normalizeEntry(show, { status: "completed" })).toEqual({ status: "completed", progress: 9 });
    expect(normalizeEntry(film, { status: "completed" })).toEqual({ status: "completed" });
  });

  it("clamps progress to a known total and saves the exact partial count", () => {
    expect(normalizeEntry(show, { status: "in_progress", progress: 12 })).toEqual({ status: "completed", progress: 9 });
    expect(normalizeEntry(show, { status: "in_progress", progress: 4 })).toEqual({ status: "in_progress", progress: 4 });
  });

  it("leaves ongoing works alone", () => {
    expect(normalizeEntry(manga, { status: "in_progress", progress: 500 })).toEqual({ status: "in_progress", progress: 500 });
  });
});

describe("formatting", () => {
  it("formats release dates to the precision known", () => {
    expect(formatReleaseDate("2013-06-14", "day")).toBe("14 Jun 2013");
    expect(formatReleaseDate("2013-06-01", "month")).toBe("Jun 2013");
    expect(formatReleaseDate("2013-01-01", "year")).toBe("2013");
    expect(formatReleaseDate(null, null)).toBe("Date unknown");
  });

  it("describes partial progress per unit", () => {
    expect(describeProgress("episode", 4, 9)).toBe("4 / 9 episodes");
    expect(describeProgress("page", 120, 300)).toBe("120 / 300 pages");
    expect(describeProgress("chapter", 1, null)).toBe("1 chapter");
    expect(describeProgress("hour", 8, 20)).toBe("8 / ~20 hrs");
    expect(describeProgress("none", 0, null)).toBe("");
  });
});
