import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  MEDIA_LABELS,
  RELATION_LABELS,
  describeUnits,
  formatRating,
  statusLabel,
  type FranchiseDetail,
  type WorkSummary,
} from "@canon/core";
import { api } from "../../../lib/api";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const f = await api.getFranchise(slug).catch(() => null);
  return { title: f?.name ?? "Franchise", description: f?.description ?? undefined };
}

function relationLines(f: FranchiseDetail, work: WorkSummary): string[] {
  const byId = new Map(f.works.map((w) => [w.id, w]));
  return f.relations
    .filter((r) => r.fromWorkId === work.id)
    .map((r) => `${RELATION_LABELS[r.kind]} ${byId.get(r.toWorkId)?.title ?? "another work"}`);
}

export default async function FranchisePage({ params }: Props) {
  const { slug } = await params;
  const franchise = await api.getFranchise(slug);
  if (!franchise) notFound();

  const entryByWork = new Map(franchise.myEntries.map((e) => [e.workId, e]));
  const logged = franchise.myEntries.filter((e) => e.status !== "planned").length;
  const total = franchise.works.length;

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-wrap items-end justify-between gap-6 border-b border-line pb-8">
        <div className="flex max-w-2xl flex-col gap-3">
          <h1 className="text-4xl font-bold tracking-tight">{franchise.name}</h1>
          <p className="text-muted">{total} works</p>
          {franchise.description && <p>{franchise.description}</p>}
        </div>
        <div className="w-full max-w-xs rounded-xl border border-line p-5 shadow-[0_6px_16px_rgba(0,0,0,0.12)]">
          <div className="text-xl font-bold">
            {logged} of {total} <span className="text-base font-normal">logged</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded bg-line">
            <div className="h-2 rounded bg-accent" style={{ width: `${total ? (logged / total) * 100 : 0}%` }} />
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="text-2xl font-bold">Every version, in release order</h2>
        <ul className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
          {franchise.works.map((w) => {
            const entry = entryByWork.get(w.id);
            return (
              <li key={w.id} className="flex flex-col gap-2">
                <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-neutral-200">
                  {w.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={w.coverUrl} alt={`Poster for ${w.title}`} className="h-full w-full object-cover" />
                  ) : (
                    <span className="absolute inset-x-3 bottom-3 text-lg font-extrabold leading-tight">{w.title}</span>
                  )}
                  <span className="absolute left-2 top-2 rounded-full bg-white px-2 py-0.5 text-xs font-bold">
                    {MEDIA_LABELS[w.type]}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="font-bold leading-tight">{w.title}</span>
                  <span className="shrink-0">{formatRating(w.averageRating)}</span>
                </div>
                <div className="text-sm text-muted">
                  {[w.releaseYear, describeUnits(w.progressUnit, w.totalUnits)].filter(Boolean).join(" · ")}
                </div>
                {relationLines(franchise, w).map((line) => (
                  <div key={line} className="text-sm text-muted">
                    {line}
                  </div>
                ))}
                <div className="text-sm font-bold">
                  {entry
                    ? `${statusLabel(entry.status, w.type)}${entry.rating != null ? ` · ${formatRating(entry.rating)}` : ""}`
                    : "Not logged"}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
