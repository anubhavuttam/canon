"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MEDIA_LABELS, describeUnits, type WorkSummary } from "@canon/core";
import { browserApi } from "../lib/browser-api";
import { ArtTile, Icon, ICONS } from "./ui";

/** Search-as-you-type for the work to log. */
export function LogPicker({ suggestions }: { suggestions: WorkSummary[] }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<WorkSummary[] | null>(null);

  useEffect(() => {
    const term = q.trim();
    if (!term) {
      setResults(null);
      return;
    }
    const t = setTimeout(async () => {
      try {
        setResults((await browserApi.search(term)).works);
      } catch {
        setResults([]);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  const list = results ?? suggestions;
  return (
    <div className="flex flex-col gap-6">
      <label className="flex h-14 items-center gap-3 rounded-full border border-line-strong px-5 shadow-[0_1px_2px_rgba(0,0,0,.08),0_4px_12px_rgba(0,0,0,.05)]">
        <Icon d={ICONS.search} size={18} strokeWidth={2.5} />
        <span className="sr-only">Find a work to log</span>
        <input
          autoFocus
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Any game, series, film, anime, manga, comic or book"
          className="min-w-0 flex-1 border-0 bg-transparent text-base outline-none"
        />
      </label>
      <h2 className="m-0 text-lg font-bold">{results ? `${results.length} results` : "Up next for you"}</h2>
      {list.length === 0 && <p className="m-0 text-muted">{results ? "Nothing found. Try another title, or the original-language one." : "Nothing up next."}</p>}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-x-5 gap-y-6">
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
