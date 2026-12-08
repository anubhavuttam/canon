"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MEDIA_LABELS, formatReleaseDate, type EditorOrderDto, type OrderRevisionDto } from "@canon/core";
import { browserApi } from "../lib/browser-api";
import { errorMessage } from "../lib/errors";
import { FIELD, Icon } from "./ui";

const STATUS_STYLE = {
  draft: "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200",
  published: "bg-emerald-100 text-emerald-900 dark:bg-emerald-400/15 dark:text-emerald-200",
  hidden: "bg-neutral-200 text-neutral-700 dark:bg-white/10 dark:text-neutral-300",
} as const;

/** Review a chronological order: reorder steps, approve (publish), and roll back revisions. */
export function EditorOrderCard({ order }: { order: EditorOrderDto }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [steps, setSteps] = useState(order.steps);
  const [summary, setSummary] = useState("");
  const [revisions, setRevisions] = useState<OrderRevisionDto[] | null>(null);
  const dirty = steps.some((s, i) => s.work.id !== order.steps[i]?.work.id);

  const run = (fn: () => Promise<unknown>) => {
    setError(null);
    startTransition(async () => {
      try {
        await fn();
        if (revisions) setRevisions(await browserApi.editor.revisions(order.id));
        router.refresh();
      } catch (e) {
        setError(errorMessage(e, "Couldn't save that change. Try again."));
      }
    });
  };

  const move = (i: number, by: -1 | 1) => {
    const j = i + by;
    if (j < 0 || j >= steps.length) return;
    const next = [...steps];
    [next[i], next[j]] = [next[j]!, next[i]!];
    setSteps(next);
  };

  return (
    <article className={`flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 ${pending ? "opacity-60" : ""}`}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          <h2 className="text-xl font-semibold">
            {order.franchise.name} · {order.title}
          </h2>
          <p className="text-sm text-muted">
            Source: {order.source} · revision {order.revision}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_STYLE[order.status]}`}>
          {{ draft: "Unverified draft", published: "Published", hidden: "Hidden" }[order.status]}
        </span>
      </header>

      <ol className="flex flex-col divide-y divide-line rounded-2xl border border-line">
        {steps.map((s, i) => (
          <li key={s.work.id} className="flex items-center gap-3 px-3 py-2 text-sm">
            <span className="w-6 text-right font-bold text-muted">{i + 1}</span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold">{s.work.title}</span>
              <span className="text-xs text-muted">
                {MEDIA_LABELS[s.work.type]} · {formatReleaseDate(s.work.releaseDate, s.work.releaseDatePrecision)} · placed
                by {s.placedBy}
                {s.note ? ` · “${s.note}”` : ""}
              </span>
            </div>
            <button
              type="button"
              aria-label={`Move ${s.work.title} up`}
              disabled={pending || i === 0}
              onClick={() => move(i, -1)}
              className="grid h-8 w-8 place-items-center rounded-full bg-ink/[.06] hover:bg-ink/[.1] disabled:opacity-30 disabled:hover:bg-ink/[.06]"
            >
              <Icon d="M12 19V5M6 11l6-6 6 6" size={14} strokeWidth={2.5} />
            </button>
            <button
              type="button"
              aria-label={`Move ${s.work.title} down`}
              disabled={pending || i === steps.length - 1}
              onClick={() => move(i, 1)}
              className="grid h-8 w-8 place-items-center rounded-full bg-ink/[.06] hover:bg-ink/[.1] disabled:opacity-30 disabled:hover:bg-ink/[.06]"
            >
              <Icon d="M12 5v14M6 13l6 6 6-6" size={14} strokeWidth={2.5} />
            </button>
          </li>
        ))}
      </ol>

      {dirty && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="What changed? (required)"
            aria-label="What changed? (required)"
            required
            maxLength={500}
            className={`h-10 min-w-64 flex-1 rounded-lg px-4 text-sm ${FIELD}`}
          />
          <button
            type="button"
            disabled={pending || !summary.trim()}
            onClick={() =>
              run(async () => {
                await browserApi.editor.replaceSteps(order.id, {
                  steps: steps.map((s) => ({ workId: s.work.id, note: s.note })),
                  summary: summary.trim(),
                });
                setSummary("");
              })
            }
            className="h-10 rounded-lg bg-ink px-5 text-sm font-semibold text-paper disabled:opacity-40"
          >
            Save order
          </button>
          <button type="button" disabled={pending} onClick={() => setSteps(order.steps)} className="h-10 rounded-lg px-4 text-sm font-semibold hover:bg-ink/[.06] disabled:opacity-40">
            Undo changes
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {order.status !== "published" && (
          <button
            type="button"
            disabled={pending || dirty}
            onClick={() => run(() => browserApi.editor.setStatus(order.id, { status: "published" }))}
            className="h-10 rounded-lg bg-accent px-5 text-sm font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-40 disabled:hover:bg-accent"
          >
            Approve and publish
          </button>
        )}
        {order.status === "published" && (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => browserApi.editor.setStatus(order.id, { status: "draft" }))}
            className="h-10 rounded-lg bg-surface inset-ring inset-ring-ink px-5 text-sm font-semibold hover:bg-soft disabled:opacity-40"
          >
            Unpublish (back to draft)
          </button>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            revisions
              ? setRevisions(null)
              : run(async () => setRevisions(await browserApi.editor.revisions(order.id)))
          }
          className="h-10 rounded-lg px-4 text-sm font-semibold hover:bg-ink/[.06] disabled:opacity-40"
        >
          {revisions ? "Hide history" : "History"}
        </button>
      </div>

      {revisions && (
        <ul className="flex flex-col divide-y divide-line rounded-2xl border border-line text-sm">
          {revisions.map((r) => (
            <li key={r.revision} className="flex items-center justify-between gap-3 px-3 py-2">
              <span>
                <strong>#{r.revision}</strong> {r.summary} · {r.status} · {r.stepCount} steps · {r.authorUsername ?? "pipeline"} ·{" "}
                {new Date(r.createdAt).toLocaleString()}
              </span>
              {r.revision !== order.revision && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => browserApi.editor.rollback(order.id, r.revision))}
                  className="h-9 shrink-0 rounded-lg px-3.5 font-semibold text-accent-fg hover:bg-accent-fg/10 disabled:opacity-40"
                >
                  Roll back to this
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p role="alert" className="text-sm text-accent-fg">
          {error}
        </p>
      )}
    </article>
  );
}
