import type { Metadata } from "next";
import Link from "next/link";
import { MEDIA_LABELS, MEDIA_PLURALS, MEDIA_TYPES, describeUnits, starAverage, type MediaType } from "@canon/core";
import { MediumNav } from "../../components/MediumNav";
import { ArtTile, Avatar, MediumChip } from "../../components/ui";
import { personalApi } from "../../lib/api";

type Props = { searchParams: Promise<{ q?: string; medium?: string }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { q } = await searchParams;
  return { title: q ? `"${q}"` : "Search", robots: { index: false } };
}

export default async function SearchPage({ searchParams }: Props) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const medium = (MEDIA_TYPES as readonly string[]).includes(sp.medium ?? "") ? (sp.medium as MediaType) : undefined;
  const results = q ? await personalApi.search(q, medium).catch(() => null) : null;
  const href = (m?: MediaType) => `/search?${new URLSearchParams({ q, ...(m && { medium: m }) }).toString()}`;
  const none = results && !results.franchises.length && !results.works.length && !results.people.length;

  return (
    <>
      {q && <MediumNav label="Filter results by medium" active={medium} href={href} />}
      <main className="mx-auto max-w-[1120px] px-6 pb-16 pt-8">
        <h1 className="m-0 text-[30px] font-bold tracking-[-0.025em]">{q ? `Results for "${q}"` : "Search"}</h1>
        <p className="mt-1.5 text-sm text-muted">
          {q ? `${medium ? MEDIA_PLURALS[medium] : "Every medium"} · works, franchises and people` : "Search any story by its English, original or alternate title."}
        </p>
        {!q && (
          <form action="/search" className="mt-6 flex max-w-xl gap-2">
            <label className="sr-only" htmlFor="q">
              Search
            </label>
            <input id="q" name="q" autoFocus placeholder="Attack on Titan, 進撃の巨人, The Last of Us…" className="h-12 flex-1 rounded-full border border-line-strong bg-surface px-5 shadow-[var(--elev-pill)] outline-none placeholder:text-muted focus:border-edge focus:shadow-[var(--elev-pill-hover)]" />
            <button className="h-12 rounded-full bg-accent px-6 font-semibold text-on-accent hover:bg-accent-hover">Search</button>
          </form>
        )}
        {results === null && q && <p className="mt-6 text-muted">Search is unavailable right now.</p>}
        {none && <p className="mt-6 text-muted">Nothing found. Try another spelling, or the title in its original language.</p>}

        {results && results.franchises.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-4 mt-0 text-xl font-bold">Franchises</h2>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {results.franchises.map((f) => (
                <li key={f.id}>
                  <Link href={`/franchise/${f.slug}`} className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-5 no-underline hover:border-line-strong hover:shadow-[var(--elev-card)]">
                    <span className="text-lg font-bold">{f.name}</span>
                    <span className="text-sm text-muted">{f.workCount} works</span>
                    <span className="flex flex-wrap gap-1.5">
                      {f.media.map((m) => (
                        <MediumChip key={m} type={m} label={MEDIA_PLURALS[m]} />
                      ))}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {results && results.works.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-4 mt-0 text-xl font-bold">Works</h2>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-x-5 gap-y-7">
              {results.works.map((w) => (
                <li key={w.id}>
                  <Link href={`/work/${w.slug}`} className="flex flex-col gap-2 no-underline">
                    <ArtTile work={w} className="aspect-[2/3]" titleSize={15} />
                    <span className="flex justify-between gap-2">
                      <span className="text-[15px] font-semibold leading-tight">{w.title}</span>
                      <span className="whitespace-nowrap text-sm">{starAverage(w.averageRating)}</span>
                    </span>
                    <span className="text-[13px] text-muted">
                      {[MEDIA_LABELS[w.type], w.releaseYear, describeUnits(w.progressUnit, w.totalUnits)].filter(Boolean).join(" · ")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {results && results.people.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-4 mt-0 text-xl font-bold">People</h2>
            <ul className="flex flex-col">
              {results.people.map((p) => (
                <li key={p.id}>
                  <Link href={`/u/${p.username}`} className="flex items-center gap-3.5 border-b border-line py-3 no-underline">
                    <Avatar user={p} />
                    <span>
                      <span className="block text-[15px] font-semibold">{p.displayName ?? p.username}</span>
                      <span className="block text-[13px] text-muted">@{p.username}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link href={`/people?${new URLSearchParams({ q }).toString()}`} className="mt-3 inline-block text-sm font-semibold">
              Follow people matching &ldquo;{q}&rdquo;
            </Link>
          </section>
        )}
      </main>
    </>
  );
}
