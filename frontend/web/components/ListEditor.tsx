"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition, type FormEvent, type MouseEvent } from "react";
import { MEDIA_LABELS, describeUnits, type ListDto, type WorkSummary } from "@canon/core";
import { browserApi } from "../lib/browser-api";
import { errorMessage } from "../lib/errors";
import { ArtTile, FIELD, FIELD_WRAP, Icon, ICONS } from "./ui";

/** Search results for one term, or `failed` when the search itself didn't work. */
type Results = { term: string; works: WorkSummary[]; failed?: boolean };

const MAX_WORKS = 500;
const meta = (w: WorkSummary) => [MEDIA_LABELS[w.type], w.releaseYear, describeUnits(w.progressUnit, w.totalUnits)].filter(Boolean).join(" · ");

/**
 * Makes a new list, or edits one (`list`): a title, an optional description, and works found by
 * search, kept in the order you put them. Saving replaces the whole list.
 */
export function ListEditor({ list, cancelHref }: { list?: ListDto; cancelHref: string }) {
  const router = useRouter();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState(list?.title ?? "");
  const [description, setDescription] = useState(list?.description ?? "");
  const [works, setWorks] = useState<WorkSummary[]>(list?.works ?? []);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Results | null>(null);
  const [error, setError] = useState<string | null>(null);
  const term = q.trim();

  useEffect(() => {
    if (!term) return;
    // Debounced, and answers for an older term are dropped (the same as the log picker).
    let stale = false;
    const t = setTimeout(async () => {
      try {
        const found = await browserApi.search(term);
        if (!stale) setResults({ term, works: found.works });
      } catch {
        if (!stale) setResults({ term, works: [], failed: true });
      }
    }, 200);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [term]);

  const current = term && results?.term === term ? results : null;
  const searching = Boolean(term) && !current;
  // While a search runs, keep showing the last results (dimmed) instead of flashing an empty list.
  const shown = term ? (current ?? results) : null;
  const chosen = new Set(works.map((w) => w.id));
  const full = works.length >= MAX_WORKS;

  const changed =
    title.trim() !== (list?.title ?? "") ||
    description.trim() !== (list?.description ?? "") ||
    works.map((w) => w.id).join() !== (list?.works ?? []).map((w) => w.id).join();

  const add = (w: WorkSummary) => setWorks((ws) => (ws.some((x) => x.id === w.id) || ws.length >= MAX_WORKS ? ws : [...ws, w]));
  const remove = (workId: string) => setWorks((ws) => ws.filter((w) => w.id !== workId));
  const move = (from: number, to: number) =>
    setWorks((ws) => {
      if (to < 0 || to >= ws.length) return ws;
      const next = [...ws];
      const [w] = next.splice(from, 1);
      if (!w) return ws;
      next.splice(to, 0, w);
      return next;
    });

  /** Typed changes aren't saved until Save, so ask before leaving them. */
  const guardLeave = (e: MouseEvent) => {
    if (changed && !window.confirm("Discard your changes to this list?")) e.preventDefault();
  };

  function save(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (!title.trim()) return setError("Give the list a title.");
    setError(null);
    startTransition(async () => {
      try {
        const input = { title: title.trim(), description: description.trim() || null, workIds: works.map((w) => w.id) };
        const saved = list ? await browserApi.updateList(list.id, input) : await browserApi.createList(input);
        router.push(`/lists/${saved.id}`);
        router.refresh();
      } catch (err) {
        setError(errorMessage(err, "Couldn't save the list. Try again."));
      }
    });
  }

  const iconButton = "grid h-9 w-9 place-items-center rounded-full hover:bg-ink/[.08] disabled:opacity-30 disabled:hover:bg-transparent";

  return (
    <form onSubmit={save} className={`flex flex-col gap-7 ${pending ? "opacity-80" : ""}`}>
      <div>
        <label htmlFor={`${id}-title`} className="mb-2 block text-[15px] font-bold">
          Title
        </label>
        <input
          id={`${id}-title`}
          required
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Where to start with The Last of Us"
          className={`h-12 w-full rounded-lg px-4 text-[15px] ${FIELD}`}
        />
      </div>

      <div>
        <label htmlFor={`${id}-description`} className="mb-2 block text-[15px] font-bold">
          Description <span className="font-medium text-muted">(optional)</span>
        </label>
        <textarea
          id={`${id}-description`}
          rows={3}
          maxLength={1_000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What ties these together?"
          className={`w-full resize-y rounded-lg px-4 py-3 text-[15px] leading-normal ${FIELD}`}
        />
      </div>

      <section aria-labelledby={`${id}-works`}>
        <h2 id={`${id}-works`} className="mb-3 mt-0 text-[15px] font-bold">
          Works <span className="font-medium text-muted">({works.length})</span>
        </h2>
        {works.length === 0 ? (
          <div className="rounded-2xl bg-soft p-6 text-center text-sm text-muted">No works yet. Find them below and add them in the order you want.</div>
        ) : (
          <ol className="m-0 flex list-none flex-col p-0">
            {works.map((w, i) => (
              <li key={w.id} className="flex items-center gap-3 border-b border-line py-2">
                <span className="w-6 flex-none text-center text-sm font-bold tabular-nums text-muted">{i + 1}</span>
                <ArtTile work={w} badge={null} showTitle={false} rounded="rounded" className="h-12 w-8 shrink-0" sizes="32px" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{w.title}</span>
                  <span className="block truncate text-[13px] text-muted">{meta(w)}</span>
                </span>
                <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move ${w.title} up`} className={iconButton}>
                  <Icon d={ICONS.chevron} size={16} strokeWidth={2.5} className="-rotate-90" />
                </button>
                <button type="button" onClick={() => move(i, i + 1)} disabled={i === works.length - 1} aria-label={`Move ${w.title} down`} className={iconButton}>
                  <Icon d={ICONS.chevron} size={16} strokeWidth={2.5} className="rotate-90" />
                </button>
                <button type="button" onClick={() => remove(w.id)} aria-label={`Remove ${w.title}`} className={iconButton}>
                  <Icon d={ICONS.close} size={14} strokeWidth={2.5} />
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby={`${id}-add`}>
        <h2 id={`${id}-add`} className="mb-3 mt-0 text-[15px] font-bold">
          Add works
        </h2>
        <label className={`flex h-12 items-center gap-3 rounded-lg px-4 ${FIELD_WRAP}`}>
          <Icon d={ICONS.search} size={18} strokeWidth={2.5} />
          <span className="sr-only">Find a work to add</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            // Enter searches as you type already; it shouldn't save the list.
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            placeholder="Any game, series, film, anime, manga, comic or book"
            className="min-w-0 flex-1 border-0 bg-transparent text-[15px] outline-none placeholder:text-muted"
          />
        </label>
        {full && <p className="mb-0 mt-3 text-sm text-muted">A list holds up to {MAX_WORKS} works.</p>}
        <p className="sr-only" aria-live="polite">
          {searching ? "Searching" : current ? `${current.works.length} results` : ""}
        </p>
        {term && !searching && current && current.works.length === 0 && (
          <p className="mb-0 mt-3 text-sm text-muted">
            {current.failed ? "Search is unavailable right now. Try again in a moment." : "Nothing found. Try another title, or the original-language one."}
          </p>
        )}
        {shown && (
          <ul className={`m-0 mt-3 flex list-none flex-col p-0 ${searching ? "opacity-60" : ""}`}>
            {shown.works.map((w) => {
              const added = chosen.has(w.id);
              return (
                <li key={w.id} className="flex items-center gap-3 border-b border-line py-2">
                  <ArtTile work={w} badge={null} showTitle={false} rounded="rounded" className="h-12 w-8 shrink-0" sizes="32px" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{w.title}</span>
                    <span className="block truncate text-[13px] text-muted">{meta(w)}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => add(w)}
                    disabled={added || full}
                    aria-label={added ? `${w.title} is on the list` : `Add ${w.title}`}
                    className="h-9 rounded-lg bg-surface inset-ring inset-ring-ink px-3.5 text-sm font-semibold hover:bg-soft disabled:opacity-60 disabled:hover:bg-surface"
                  >
                    {added ? "Added" : "Add"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {error && (
        <p role="alert" className="m-0 text-sm text-accent-fg">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2 border-t border-line pt-5">
        <Link
          href={cancelHref}
          onClick={guardLeave}
          className="flex h-12 items-center rounded-lg bg-surface inset-ring inset-ring-ink px-6 text-[15px] font-semibold no-underline hover:bg-soft"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={pending}
          className="h-12 rounded-lg bg-accent px-7 text-[15px] font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-60 disabled:hover:bg-accent"
        >
          {pending ? "Saving…" : list ? "Save list" : "Create list"}
        </button>
      </div>
    </form>
  );
}
