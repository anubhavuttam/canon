"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MEDIA_LABELS, describeUnits, type WorkSummary } from "@canon/core";
import { browserApi } from "../lib/browser-api";
import { ArtTile, Icon, ICONS } from "./ui";

/** Search results for one term, or `failed` when the search itself didn't work. */
type Results = { term: string; works: WorkSummary[]; failed?: boolean };

/** Search-as-you-type for the work to log. */
export function LogPicker({ suggestions }: { suggestions: WorkSummary[] }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Results | null>(null);
  const term = q.trim();

  useEffect(() => {
    if (!term) return;
    // Debounced, and answers for an older term are dropped, so a slow early answer ("at")
    // can't replace the results for what's in the box now ("attack").
    let stale = false;
    const t = setTimeout(async () => {
      try {
        const { works } = await browserApi.search(term);
        if (!stale) setResults({ term, works });
      } catch {
        if (!stale) setResults({ term, works: [], failed: true });
      }
    }, 200);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [term]);

  // Results count only while they match the box; an emptied box goes back to the suggestions.
  const current = term && results?.term === term ? results : null;
  const searching = Boolean(term) && !current;
  // While a search runs, keep showing what was there (dimmed) instead of flashing an empty grid.
  const list = !term ? suggestions : (current ?? results)?.works ?? suggestions;
  return (
    <div className="flex flex-col gap-6">
      <label className="flex h-14 items-center gap-3 rounded-full border border-line-strong bg-surface px-5 shadow-[var(--elev-pill)] focus-within:border-edge focus-within:shadow-[var(--elev-pill-hover)]">
        <Icon d={ICONS.search} size={18} strokeWidth={2.5} />
        <span className="sr-only">Find a work to log</span>
        <input
          autoFocus
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Any game, series, film, anime, manga, comic or book"
          className="min-w-0 flex-1 border-0 bg-transparent text-base outline-none placeholder:text-muted"
        />
      </label>
      <h2 className="m-0 text-lg font-bold" aria-live="polite">
        {!term ? "Up next for you" : searching ? "Searching…" : `${current?.works.length ?? 0} results`}
      </h2>
      {!searching && list.length === 0 && (
        <p className="m-0 text-muted">
          {!term ? "Nothing up next." : current?.failed ? "Search is unavailable right now. Try again in a moment." : "Nothing found. Try another title, or the original-language one."}
        </p>
      )}
      <ul className={`grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-x-5 gap-y-6 ${searching ? "opacity-60" : ""}`}>
        {list.map((w) => (
          <li key={w.id}>
            <Link href={`/log/${w.slug}`} className="flex flex-col gap-2 no-underline">
              <ArtTile work={w} className="aspect-[2/3]" titleSize={15} />
              <span className="text-[15px] font-semibold leading-tight">{w.title}</span>
              <span className="text-[13px] text-muted">
                {[MEDIA_LABELS[w.type], w.releaseYear, describeUnits(w.progressUnit, w.totalUnits)].filter(Boolean).join(" · ")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
