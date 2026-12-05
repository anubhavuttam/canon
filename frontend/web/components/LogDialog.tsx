"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition, type KeyboardEvent, type MouseEvent } from "react";
import {
  MEDIA_LABELS,
  describeUnits,
  loggedOnLabel,
  progressLabel,
  repeatLabel,
  scoreOnScale,
  statusChoices,
  type EntryStatus,
  type RatingScale,
  type UserEntryDto,
  type WorkSummary,
} from "@canon/core";
import { browserApi } from "../lib/browser-api";
import { errorMessage } from "../lib/errors";
import { ArtTile, Icon, ICONS } from "./ui";

export interface LogDialogProps {
  work: Pick<WorkSummary, "id" | "slug" | "title" | "type" | "releaseYear" | "progressUnit" | "totalUnits" | "coverUrl"> & {
    synopsis?: string | null;
  };
  franchise: { slug: string; name: string } | null;
  /** "Adapts the first half of The Last of Us Part II." */
  relation: string | null;
  entry: UserEntryDto | null;
  ratingScale: RatingScale;
  /** Where Close / Cancel go. */
  closeHref: string;
  /** Spoiler-safe: the synopsis is after the user's current step. */
  hideSynopsis?: boolean;
  /** Set for signed-out visitors: they can read the work, and Save asks them to sign in (and come back here). */
  signInHref?: string | null;
}

const PLATFORMS = ["PS5", "PS4", "PS3", "PC", "Xbox Series X|S", "Xbox One", "Switch", "Switch 2", "Mobile"];
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const noSubscribe = () => () => {};
/**
 * Today in the visitor's own time zone. The server can't know it (its "today" can be a day off
 * around midnight), so it renders nothing and the browser fills it in while hydrating.
 */
const useLocalToday = () => useSyncExternalStore(noSubscribe, today, () => null);

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary';

function Star({ fill }: { fill: "full" | "half" | "none" }) {
  const id = `half${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true">
      {fill === "half" && (
        <defs>
          <linearGradient id={id}>
            <stop offset="50%" style={{ stopColor: "var(--color-ink)" }} />
            <stop offset="50%" stopColor="transparent" />
          </linearGradient>
        </defs>
      )}
      <path
        d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"
        fill={fill === "half" ? `url(#${id})` : undefined}
        className={fill === "full" ? "fill-ink stroke-ink" : fill === "half" ? "stroke-ink" : "fill-none stroke-edge"}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The log dialog: status, exact progress, rating, date, rewatch, review, share. */
export function LogDialog({ work, franchise, relation, entry, ratingScale, closeHref, hideSynopsis, signInHref }: LogDialogProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const closeRef = useRef<HTMLAnchorElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const localToday = useLocalToday();

  const choices = statusChoices(work.type);
  const initialChoice = entry
    ? Math.max(0, choices.findIndex((c) => c.status === entry.status && Boolean(c.fullCompletion) === entry.fullCompletion))
    : 0;
  const total = work.progressUnit === "none" ? null : work.totalUnits;
  const hasUnits = work.progressUnit !== "none";
  const isHours = work.progressUnit === "hour";

  const [choice, setChoice] = useState(initialChoice);
  const [progress, setProgress] = useState(entry?.progress ?? 0);
  const [stars, setStars] = useState<number>(entry?.rating != null ? Math.round(entry.rating / 10) / 2 : 0);
  // null until the person picks a date: then it's today, wherever they are.
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const loggedOn = pickedDate ?? localToday ?? "";
  const [repeat, setRepeat] = useState(false);
  const [platform, setPlatform] = useState(entry?.platform ?? "PS5");
  const [review, setReview] = useState("");
  const [spoilers, setSpoilers] = useState(false);
  const [shared, setShared] = useState(true);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [askSignIn, setAskSignIn] = useState(false);

  useEffect(() => closeRef.current?.focus(), []);

  const selected = choices[choice]!;
  const max = total ?? 9999;
  const set = (n: number) => setProgress(Math.max(0, Math.min(max, n)));
  const unitShort = isHours ? "h" : work.progressUnit === "chapter" ? "Ch." : "";
  const progressText = isHours ? `${progress} h` : unitShort ? `${unitShort} ${progress}` : total ? `${progress} / ${total}` : String(progress);
  const progressNote = total
    ? progress >= total
      ? "All done"
      : `${total - progress} left`
    : isHours
      ? total
        ? `Main story is about ${total} h`
        : "Hours played so far"
      : "Ongoing";
  const pct = total ? Math.round((progress / total) * 100) : 0;
  const score = stars ? Math.round(stars * 20) : null;
  const verb = selected.label;

  function save() {
    if (pending) return;
    // Signed out: the API would only answer "Sign in required", so say it here, with the way in.
    if (signInHref) return setAskSignIn(true);
    setError(null);
    startTransition(async () => {
      try {
        const done = selected.status === "completed";
        await browserApi.upsertEntry(work.id, {
          status: selected.status as EntryStatus,
          ...(hasUnits && { progress: done && total ? total : progress }),
          rating: score,
          ...(review.trim() && { review: review.trim(), containsSpoilers: spoilers }),
          isRewatch: repeat,
          loggedOn: loggedOn || today(),
          ...(work.type === "game" && { platform }),
          fullCompletion: Boolean(selected.fullCompletion),
          shared,
        });
        const shownProgress = hasUnits && !done ? ` · ${progressText}` : "";
        setSaved(`Logged ${work.title} · ${verb}${shownProgress}${score != null ? ` · ${scoreOnScale(score, ratingScale)}` : ""}. Added to your diary.`);
        setReview("");
        router.refresh();
      } catch (e) {
        setError(errorMessage(e, "Couldn't save your log. Try again."));
      }
    });
  }

  function remove() {
    if (pending) return;
    if (!window.confirm(`Remove ${work.title} from your log? Your status, progress and rating for it will be deleted. This can't be undone.`)) return;
    setError(null);
    startTransition(async () => {
      try {
        await browserApi.deleteEntry(work.id);
        router.push(closeHref, { scroll: false });
        router.refresh();
      } catch (e) {
        setError(errorMessage(e, "Couldn't remove it from your log. Try again."));
      }
    });
  }

  /** A typed review isn't saved until "Save log", so ask before throwing it away. */
  const mayLeave = () => !review.trim() || window.confirm("Discard your review? It hasn't been saved yet.");
  const guardLeave = (e: MouseEvent) => {
    if (!mayLeave()) e.preventDefault();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      if (mayLeave()) router.push(closeHref, { scroll: false });
      return;
    }
    // Keep Tab inside the dialog (it's modal), wrapping from the last control to the first and back.
    if (e.key !== "Tab" || !dialogRef.current) return;
    const items = [...dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const pill = (on: boolean) =>
    `h-11 rounded-full border px-[18px] text-sm font-semibold ${on ? "border-ink bg-ink text-paper" : "border-line-strong bg-surface text-ink hover:border-ink"}`;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-[var(--overlay)] px-4 py-12 backdrop-blur-[2px]" onKeyDown={onKeyDown}>
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="log-title"
        className={`mx-auto max-w-[920px] overflow-hidden rounded-2xl bg-surface shadow-[var(--elev-modal)] ${pending ? "opacity-80" : ""}`}
      >
        <header className="flex items-center justify-between gap-3 border-b border-line py-3.5 pl-6 pr-4">
          <Link ref={closeRef} href={closeHref} scroll={false} onClick={guardLeave} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full hover:bg-soft">
            <Icon d={ICONS.close} size={16} strokeWidth={2.5} />
          </Link>
          <h1 id="log-title" className="m-0 text-base font-bold">
            Log {work.title}
          </h1>
          <span className="w-11" aria-hidden="true" />
        </header>

        <div className="flex flex-wrap gap-8 px-7 pb-2 pt-7">
          <div className="flex max-w-[260px] flex-[1_1_220px] flex-col gap-3.5">
            <ArtTile work={work} titleSize={18} className="aspect-[2/3]" />
            <div>
              <div className="text-lg font-bold">{work.title}</div>
              <div className="mt-0.5 text-sm text-muted">
                {[MEDIA_LABELS[work.type], work.releaseYear, describeUnits(work.progressUnit, work.totalUnits)].filter(Boolean).join(" · ")}
              </div>
            </div>
            {franchise && (
              <Link
                href={`/franchise/${franchise.slug}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-line-strong px-3.5 py-3 no-underline"
              >
                <span>
                  <span className="block text-xs text-muted">Part of</span>
                  <span className="block text-sm font-semibold">{franchise.name}</span>
                </span>
                <Icon d={ICONS.chevron} size={16} strokeWidth={2.5} />
              </Link>
            )}
            {relation && <p className="m-0 text-[13px] leading-normal text-muted">{relation}</p>}
            {work.synopsis &&
              (hideSynopsis ? (
                <details className="text-[13px] leading-normal">
                  <summary className="cursor-pointer font-semibold text-muted">Show synopsis (after where you are)</summary>
                  <p className="mt-1">{work.synopsis}</p>
                </details>
              ) : (
                <p className="m-0 text-[13px] leading-normal">{work.synopsis}</p>
              ))}
          </div>

          <div className="flex min-w-0 flex-[999_1_420px] flex-col gap-[26px]">
            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-2.5 p-0 text-[15px] font-bold">Status</legend>
              <div className="flex flex-wrap gap-2">
                {choices.map((c, i) => (
                  <button key={c.label} type="button" aria-pressed={i === choice} onClick={() => setChoice(i)} className={pill(i === choice)}>
                    {c.label}
                  </button>
                ))}
              </div>
            </fieldset>

            {hasUnits && (
              <div>
                <div className="mb-2.5 flex items-baseline justify-between gap-3">
                  <span className="text-[15px] font-bold">{progressLabel(work.progressUnit, work.type)}</span>
                  <span className="text-[13px] text-muted">{progressNote}</span>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center overflow-hidden rounded-xl border border-edge focus-within:border-ink">
                    <button type="button" aria-label="Decrease" onClick={() => set(progress - 1)} className="h-12 w-12 bg-surface text-[22px] hover:bg-soft">
                      −
                    </button>
                    <label className="sr-only" htmlFor="log-progress">
                      {progressLabel(work.progressUnit, work.type)}
                    </label>
                    <input
                      id="log-progress"
                      inputMode="numeric"
                      value={progress}
                      onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")) || 0)}
                      aria-describedby="log-progress-text"
                      className="w-[88px] border-0 bg-transparent text-center text-xl font-bold tabular-nums outline-none"
                    />
                    <button type="button" aria-label="Increase" onClick={() => set(progress + 1)} className="h-12 w-12 bg-surface text-[22px] hover:bg-soft">
                      +
                    </button>
                  </div>
                  <output id="log-progress-text" aria-live="polite" className="text-sm font-semibold">
                    {progressText}
                  </output>
                  {total != null && !isHours && (
                    <div className="flex flex-[1_1_160px] flex-col gap-1.5">
                      <div className="h-1.5 overflow-hidden rounded bg-line">
                        <div className="h-full rounded bg-accent" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-[13px] text-muted">{pct}% through</span>
                    </div>
                  )}
                  {work.type === "game" && (
                    <label className="flex flex-col gap-1 text-[13px] text-muted">
                      Platform
                      <select value={platform} onChange={(e) => setPlatform(e.target.value)} className="h-11 rounded-[10px] border border-edge bg-surface px-3 text-[15px] text-ink">
                        {PLATFORMS.map((p) => (
                          <option key={p}>{p}</option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                {total != null && total <= 40 && !isHours && (
                  <div role="group" aria-label={progressLabel(work.progressUnit, work.type)} className="mt-3.5 flex flex-wrap gap-1.5">
                    {Array.from({ length: total }, (_, i) => {
                      const n = i + 1;
                      const on = n <= progress;
                      return (
                        <button
                          key={n}
                          type="button"
                          aria-label={`${work.progressUnit} ${n}${on ? ", logged" : ""}`}
                          aria-pressed={on}
                          onClick={() => set(n)}
                          className={`h-11 w-11 rounded-[10px] border text-sm font-semibold ${on ? "border-accent bg-accent text-on-accent" : "border-line-strong bg-surface hover:border-ink"}`}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <span className="text-[15px] font-bold">Rating</span>
                <span className="text-[13px] text-muted">
                  {score != null ? `Shown as ${scoreOnScale(score, ratingScale)} (your scale) · saved as ${score} / 100` : "Not rated"}
                </span>
              </div>
              <div role="group" aria-label="Rating out of 5" className="flex gap-0.5">
                {[1, 2, 3, 4, 5].map((i) => (
                  <span key={i} className="relative grid h-11 w-11 place-items-center">
                    <Star fill={stars >= i ? "full" : stars >= i - 0.5 ? "half" : "none"} />
                    <button
                      type="button"
                      aria-label={`${i - 0.5} stars`}
                      aria-pressed={stars === i - 0.5}
                      onClick={() => setStars(stars === i - 0.5 ? 0 : i - 0.5)}
                      className="absolute inset-y-0 left-0 w-1/2 cursor-pointer bg-transparent"
                    />
                    <button
                      type="button"
                      aria-label={`${i} ${i === 1 ? "star" : "stars"}`}
                      aria-pressed={stars === i}
                      onClick={() => setStars(stars === i ? 0 : i)}
                      className="absolute inset-y-0 right-0 w-1/2 cursor-pointer bg-transparent"
                    />
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <label className="flex min-h-14 flex-[1_1_200px] cursor-pointer items-center gap-3 rounded-xl border border-edge bg-surface px-3.5 py-2.5 focus-within:border-ink">
                <Icon d={ICONS.calendar} size={20} strokeWidth={2} />
                <span className="flex flex-col">
                  <span className="text-[11px] font-extrabold uppercase tracking-[.4px]">{loggedOnLabel(work.type)}</span>
                  <input
                    type="date"
                    value={loggedOn}
                    max={localToday ?? undefined}
                    onChange={(e) => setPickedDate(e.target.value || null)}
                    className="border-0 bg-transparent p-0 text-[15px] outline-none"
                  />
                </span>
              </label>
              <button
                type="button"
                aria-pressed={repeat}
                onClick={() => setRepeat(!repeat)}
                className={`flex min-h-14 items-center gap-2.5 rounded-xl border px-[18px] ${repeat ? "border-ink bg-soft" : "border-edge bg-surface hover:border-ink"}`}
              >
                <Icon d={ICONS.repeat} size={20} strokeWidth={2} />
                <span className="text-[15px] font-semibold">{repeatLabel(work.type)}</span>
              </button>
            </div>

            <div>
              <label htmlFor="review" className="mb-2 block text-[15px] font-bold">
                Review <span className="font-medium text-muted">(optional)</span>
              </label>
              <textarea
                id="review"
                rows={4}
                value={review}
                onChange={(e) => setReview(e.target.value)}
                placeholder={`What did you think of ${work.title}?`}
                className="w-full resize-y rounded-xl border border-edge bg-surface px-3.5 py-3 text-[15px] leading-normal outline-none placeholder:text-muted hover:border-muted focus:border-ink focus:ring-1 focus:ring-ink"
              />
              <label className="mt-2.5 flex min-h-8 items-center gap-2.5 text-sm">
                <input type="checkbox" checked={spoilers} onChange={(e) => setSpoilers(e.target.checked)} className="h-[18px] w-[18px] accent-ink" />
                Contains spoilers
              </label>
            </div>
          </div>
        </div>

        <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line px-7 py-[18px]">
          <label className="flex min-h-11 items-center gap-2.5 text-sm">
            <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} className="h-[18px] w-[18px] accent-ink" />
            Share to my followers&apos; feed
          </label>
          <div className="flex items-center gap-2">
            {entry && (
              <button type="button" onClick={remove} disabled={pending} className="h-12 px-3 text-sm font-semibold text-muted underline hover:text-ink">
                Remove from log
              </button>
            )}
            <Link href={closeHref} scroll={false} onClick={guardLeave} className="flex h-12 items-center px-[18px] text-[15px] font-semibold underline">
              {saved ? "Done" : "Cancel"}
            </Link>
            <button type="button" onClick={save} disabled={pending} className="h-12 rounded-[10px] bg-accent px-[26px] text-base font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-60 disabled:hover:bg-accent">
              {pending ? "Saving…" : "Save log"}
            </button>
          </div>
        </footer>
        {(saved || error || askSignIn) && (
          <div role="status" className="mx-7 mb-[22px] flex items-center gap-3 rounded-xl bg-soft px-4 py-3.5 text-sm">
            {saved && !error && <Icon d={ICONS.check} size={20} strokeWidth={2.5} className="text-success" />}
            {askSignIn && signInHref ? (
              <span>
                Sign in to save this to your log.{" "}
                <Link href={signInHref} onClick={guardLeave} className="font-semibold">
                  Sign in
                </Link>
              </span>
            ) : (
              <span className={error ? "text-accent-fg" : ""}>{error ?? saved}</span>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
