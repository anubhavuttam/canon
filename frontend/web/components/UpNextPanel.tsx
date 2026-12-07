"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { describeProgress, describeUnits, type UpNextCard } from "@canon/core";
import { browserApi } from "../lib/browser-api";
import { errorMessage } from "../lib/errors";
import { ArtTile } from "./ui";

const BUMP: Record<string, string> = { episode: "+1 ep", chapter: "+1 ch", issue: "+1 issue", hour: "+1 h", volume: "+1 vol", page: "+10 pp" };

/** The next step in every followed franchise; one tap logs one more. */
export function UpNextPanel({ cards }: { cards: UpNextCard[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  // Which franchise's "+1" failed, and why. Without the catch, React would hand the error to the
  // error boundary and replace the whole page.
  const [failed, setFailed] = useState<{ id: string; text: string } | null>(null);

  const bump = (card: UpNextCard, next: NonNullable<UpNextCard["next"]>) => {
    const w = next.work;
    const step = w.progressUnit === "page" ? 10 : 1;
    const progress = (next.entry?.progress ?? 0) + step;
    setBusy(card.franchise.id);
    setFailed(null);
    startTransition(async () => {
      try {
        await browserApi.upsertEntry(w.id, w.progressUnit === "none" ? { status: "completed" } : { status: "in_progress", progress });
        router.refresh();
      } catch (e) {
        setFailed({ id: card.franchise.id, text: errorMessage(e, "Couldn't log that. Try again.") });
      } finally {
        setBusy(null);
      }
    });
  };

  return (
    <section aria-labelledby="h-cont" className="rounded-2xl border border-line bg-surface p-[22px] shadow-[var(--elev-card)]">
      <h2 id="h-cont" className="mb-1 mt-0 text-lg font-bold">
        Up next
      </h2>
      <p className="mb-3.5 mt-0 text-[13px] text-muted">The next step in every franchise you follow. One tap logs one more.</p>
      {cards.length === 0 && <p className="text-sm text-muted">Follow a franchise to see what&apos;s next.</p>}
      {cards.map((c) => {
        const n = c.next;
        const total = n?.work.totalUnits ?? null;
        const progress = n?.entry?.progress ?? 0;
        const pct = n ? (total ? Math.min(100, Math.round((progress / total) * 100)) : 0) : 100;
        return (
          <div key={c.franchise.id} className={`flex items-center gap-3 border-t border-line py-2.5 ${busy === c.franchise.id ? "opacity-60" : ""}`}>
            {n ? (
              <ArtTile work={n.work} badge={null} showTitle={false} rounded="rounded-md" className="h-[54px] w-9 shrink-0" sizes="36px" />
            ) : (
              <span className="h-[54px] w-9 shrink-0 rounded-md bg-line" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <Link
                href={`/franchise/${c.franchise.slug}${n ? `?log=${n.work.slug}` : ""}`}
                scroll={false}
                className="block truncate text-sm font-semibold no-underline"
              >
                {n ? n.work.title : c.franchise.name}
              </Link>
              <div className="truncate text-[13px] text-muted">
                {n
                  ? progress > 0
                    ? describeProgress(n.work.progressUnit, progress, total)
                    : [c.franchise.name, `step ${n.position + 1}`, describeUnits(n.work.progressUnit, total)].filter(Boolean).join(" · ")
                  : `${c.franchise.name}: all ${c.total} steps done`}
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-sm bg-line">
                <div className="h-full rounded-sm bg-accent" style={{ width: `${pct}%` }} />
              </div>
              {failed?.id === c.franchise.id && (
                <p role="alert" className="mb-0 mt-1.5 text-[13px] text-accent-fg">
                  {failed.text}
                </p>
              )}
            </div>
            {n && (
              <button
                type="button"
                disabled={pending}
                aria-label={n.work.progressUnit === "none" ? `Mark ${n.work.title} done` : `Log one more for ${n.work.title}`}
                onClick={() => bump(c, n)}
                className="h-10 min-w-[52px] rounded-full bg-ink/[.06] px-3.5 text-[13px] font-bold tabular-nums hover:bg-ink/[.1]"
              >
                {n.work.progressUnit === "none" ? "Done" : (BUMP[n.work.progressUnit] ?? "+1")}
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
