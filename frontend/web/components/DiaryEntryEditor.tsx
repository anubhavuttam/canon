"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { loggedOnLabel, repeatLabel, type DiaryEntryDto } from "@canon/core";
import { browserApi } from "../lib/browser-api";
import { errorMessage } from "../lib/errors";
import { FIELD, FIELD_WRAP, Icon, ICONS, SWITCH } from "./ui";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/**
 * "Edit" on a line of your own diary: opens a form under it for the date, review, spoiler flag,
 * rewatch flag and privacy, and a way to delete the entry. `children` (the review) shows while closed.
 */
export function DiaryEntryEditor({ entry, children }: { entry: DiaryEntryDto; children?: ReactNode }) {
  const router = useRouter();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [loggedOn, setLoggedOn] = useState(entry.loggedOn);
  const [review, setReview] = useState(entry.review ?? "");
  const [spoilers, setSpoilers] = useState(entry.containsSpoilers);
  const [rewatch, setRewatch] = useState(entry.isRewatch);
  const [shared, setShared] = useState(entry.shared);
  const [error, setError] = useState<string | null>(null);
  // After the form closes, focus goes back to its Edit button (autoFocus on the button's remount).
  const [wasOpen, setWasOpen] = useState(false);

  const changed =
    loggedOn !== entry.loggedOn ||
    review.trim() !== (entry.review ?? "") ||
    spoilers !== entry.containsSpoilers ||
    rewatch !== entry.isRewatch ||
    shared !== entry.shared;

  function reset() {
    setLoggedOn(entry.loggedOn);
    setReview(entry.review ?? "");
    setSpoilers(entry.containsSpoilers);
    setRewatch(entry.isRewatch);
    setShared(entry.shared);
    setError(null);
  }

  function cancel() {
    if (changed && !window.confirm("Discard your changes to this entry?")) return;
    reset();
    setOpen(false);
  }

  function save(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (!loggedOn) return setError("Pick a date.");
    if (!changed) return setOpen(false);
    setError(null);
    startTransition(async () => {
      try {
        await browserApi.updateLog(entry.id, {
          loggedOn,
          review: review.trim() || null,
          containsSpoilers: spoilers,
          isRewatch: rewatch,
          shared,
        });
        setOpen(false);
        router.refresh();
      } catch (err) {
        setError(errorMessage(err, "Couldn't save your changes. Try again."));
      }
    });
  }

  function remove() {
    if (pending) return;
    const ok = window.confirm(
      `Delete this diary entry for ${entry.work.title}? Its likes and comments go too, and this can't be undone. ` +
        "The work stays in your log with its status and rating.",
    );
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      try {
        await browserApi.deleteLog(entry.id);
        router.refresh();
      } catch (err) {
        setError(errorMessage(err, "Couldn't delete the entry. Try again."));
      }
    });
  }

  if (!open) {
    return (
      <>
        <button
          type="button"
          autoFocus={wasOpen}
          onClick={() => {
            setOpen(true);
            setWasOpen(true);
          }}
          aria-label={`Edit diary entry for ${entry.work.title}`}
          className="flex h-9 items-center gap-1.5 rounded-lg bg-surface inset-ring inset-ring-ink px-3.5 text-sm font-semibold hover:bg-soft"
        >
          <Icon d={ICONS.pencil} size={14} strokeWidth={2.2} />
          Edit
        </button>
        {children}
      </>
    );
  }

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape from the fields inside bubbles up to here
    <form
      onSubmit={save}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.defaultPrevented) {
          e.preventDefault();
          cancel();
        }
      }}
      aria-label={`Edit diary entry for ${entry.work.title}`} className={`flex basis-full flex-col gap-4 pb-2 pt-1 ${pending ? "opacity-80" : ""}`}>
      <div className="flex flex-wrap gap-3">
        <label className={`flex min-h-14 flex-[1_1_200px] items-center gap-3 rounded-lg px-4 py-2.5 ${FIELD_WRAP}`}>
          <Icon d={ICONS.calendar} size={20} strokeWidth={2} />
          <span className="flex flex-col">
            <span className="text-xs font-bold">{loggedOnLabel(entry.work.type)}</span>
            <input
              type="date"
              required
              value={loggedOn}
              max={today()}
              onChange={(e) => setLoggedOn(e.target.value)}
              className="border-0 bg-transparent p-0 text-[15px] outline-none"
            />
          </span>
        </label>
        <button
          type="button"
          aria-pressed={rewatch}
          onClick={() => setRewatch(!rewatch)}
          className={`flex min-h-14 items-center gap-2.5 rounded-2xl px-5 ${rewatch ? "bg-ink text-paper" : "bg-ink/[.05] hover:bg-ink/[.08]"}`}
        >
          <Icon d={ICONS.repeat} size={20} strokeWidth={2} />
          <span className="text-[15px] font-semibold">{repeatLabel(entry.work.type)}</span>
        </button>
      </div>

      <div>
        <label htmlFor={`${id}-review`} className="mb-2 block text-[15px] font-bold">
          Review <span className="font-medium text-muted">(optional)</span>
        </label>
        <textarea
          id={`${id}-review`}
          autoFocus
          rows={4}
          maxLength={10_000}
          value={review}
          onChange={(e) => setReview(e.target.value)}
          placeholder={`What did you think of ${entry.work.title}?`}
          className={`w-full resize-y rounded-lg px-4 py-3 text-[15px] leading-normal ${FIELD}`}
        />
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
          <label className="flex min-h-8 w-fit items-center gap-3 text-sm">
            <input type="checkbox" role="switch" checked={spoilers} onChange={(e) => setSpoilers(e.target.checked)} className={SWITCH} />
            Contains spoilers
          </label>
          <label className="flex min-h-8 w-fit items-center gap-3 text-sm">
            <input type="checkbox" role="switch" checked={shared} onChange={(e) => setShared(e.target.checked)} className={SWITCH} />
            Share to my followers&apos; feed
          </label>
        </div>
      </div>

      {error && (
        <p role="alert" className="m-0 text-sm text-accent-fg">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={remove}
          disabled={pending}
          className="h-11 whitespace-nowrap rounded-lg px-4 text-sm font-semibold text-accent-fg hover:bg-accent-fg/10 disabled:opacity-60"
        >
          Delete entry
        </button>
        <div className="flex gap-2">
          <button type="button" onClick={cancel} disabled={pending} className="h-11 rounded-lg bg-surface inset-ring inset-ring-ink px-5 text-sm font-semibold hover:bg-soft disabled:opacity-60">
            Cancel
          </button>
          <button
            type="submit"
            disabled={pending}
            className="h-11 rounded-lg bg-accent px-6 text-sm font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-60 disabled:hover:bg-accent"
          >
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </form>
  );
}
