"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { DATE_PRECISIONS, MEDIA_LABELS, type DatePrecision, type FlaggedWorkDto } from "@canon/core";
import { browserApi } from "../lib/browser-api";
import { errorMessage } from "../lib/errors";

/** Fix a missing or partial release date. The release order rebuilds automatically. */
export function FlaggedWorkRow({ item }: { item: FlaggedWorkDto }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState(item.work.releaseDate ?? "");
  const [precision, setPrecision] = useState<DatePrecision>("day");

  const save = () => {
    setError(null);
    startTransition(async () => {
      try {
        await browserApi.editor.updateWorkDate(item.work.id, { releaseDate: date, releaseDatePrecision: precision });
        router.refresh();
      } catch (e) {
        setError(errorMessage(e, "Couldn't save the date. Try again."));
      }
    });
  };

  return (
    <li className={`flex flex-wrap items-center gap-3 px-3 py-3 text-sm ${pending ? "opacity-60" : ""}`}>
      <div className="flex min-w-56 flex-1 flex-col">
        <span className="font-semibold">{item.work.title}</span>
        <span className="text-xs text-muted">
          {MEDIA_LABELS[item.work.type]} · {item.franchises.map((f) => f.name).join(", ") || "no franchise"} ·{" "}
          {item.reason === "no_date" ? "no release date" : `only the ${item.work.releaseDatePrecision} is known`}
        </span>
      </div>
      <input
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        className="rounded-lg border border-line px-2 py-1.5"
        aria-label={`Release date of ${item.work.title}`}
      />
      <select
        value={precision}
        onChange={(e) => setPrecision(e.target.value as DatePrecision)}
        className="rounded-lg border border-line bg-paper px-2 py-1.5"
        aria-label="Precision"
      >
        {DATE_PRECISIONS.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={pending || !date}
        onClick={save}
        className="rounded-lg bg-ink px-3 py-1.5 font-bold text-paper disabled:opacity-40"
      >
        Save date
      </button>
      {error && (
        <span role="alert" className="text-accent-fg">
          {error}
        </span>
      )}
    </li>
  );
}
