"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { DATE_PRECISIONS, MEDIA_LABELS, type DatePrecision, type FlaggedWorkDto } from "@canon/core";
import { browserApi } from "../lib/browser-api";
import { errorMessage } from "../lib/errors";
import { Select } from "./Select";
import { FIELD } from "./ui";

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
        className={`h-10 rounded-lg px-4 ${FIELD}`}
        aria-label={`Release date of ${item.work.title}`}
      />
      <Select
        label="Precision"
        value={precision}
        onChange={(v) => setPrecision(v as DatePrecision)}
        options={DATE_PRECISIONS.map((p) => ({ value: p, label: p }))}
        labelClassName="sr-only"
        buttonClassName="flex h-10 min-w-28 items-center justify-between gap-3 rounded-lg bg-surface inset-ring inset-ring-ink pl-4 pr-3 hover:bg-soft aria-expanded:bg-soft"
        listClassName="right-0 top-[calc(100%+8px)] w-44 origin-top-right"
      />
      <button
        type="button"
        disabled={pending || !date}
        onClick={save}
        className="h-10 rounded-lg bg-ink px-5 font-semibold text-paper disabled:opacity-40"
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
