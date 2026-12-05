import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Credits",
  description: "Where canon's catalogue data comes from, and the licence each source shares it under.",
};

type Source = { name: string; url: string; gives: string; licence: { name: string; url: string } | null; terms: string };

// Only sources the live catalogue actually uses (data-engineering/src/canon_data/pipeline.py, SOURCES).
// When TMDB, IGDB or the Grand Comics Database are imported, add them here first: TMDB requires its
// logo and the line "This product uses the TMDB API but is not endorsed or certified by TMDB."
const SOURCES: Source[] = [
  {
    name: "Wikidata",
    url: "https://www.wikidata.org",
    gives: "Titles in every language, release dates, and the links that tie films, series, games, books, comics, anime and manga into one franchise.",
    licence: { name: "CC0 1.0", url: "https://creativecommons.org/publicdomain/zero/1.0/" },
    terms: "Public domain. No credit is required, but it's the backbone of canon, so here it is.",
  },
  {
    name: "TVmaze",
    url: "https://www.tvmaze.com",
    gives: "TV and anime series: seasons, episode counts, air dates and posters.",
    licence: { name: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
    terms: "The TV data canon shows from TVmaze is shared under the same licence. Posters load straight from TVmaze.",
  },
  {
    name: "Wikipedia",
    url: "https://en.wikipedia.org",
    gives: "Short synopses, taken from the opening sentences of an article when no other source has one.",
    licence: { name: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
    terms: "Text by Wikipedia contributors, sometimes shortened. canon shares these synopses under the same licence.",
  },
  {
    name: "Open Library",
    url: "https://openlibrary.org",
    gives: "Books and manga or light-novel volumes: titles, dates, page counts and covers.",
    licence: null,
    terms: "Open Library, a project of the Internet Archive, asserts no rights over its data. Covers load straight from Open Library.",
  },
];

export default function CreditsPage() {
  return (
    <main className="mx-auto max-w-[720px] px-6 pb-16 pt-10">
      <h1 className="mb-3 mt-0 text-[30px] font-bold tracking-[-0.025em]">Credits</h1>
      <p className="mb-8 mt-0 text-[15px] leading-relaxed text-muted">
        canon&apos;s catalogue is built from open data. Every work keeps a record of which source each detail came from, so it can be credited
        here.
      </p>

      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {SOURCES.map((s) => (
          <li key={s.name} className="rounded-2xl border border-line bg-surface p-6">
            <h2 className="m-0 text-xl font-bold">
              <a href={s.url} rel="noopener">
                {s.name}
              </a>
            </h2>
            <p className="mb-0 mt-2 text-[15px] leading-relaxed">{s.gives}</p>
            <p className="mb-0 mt-2 text-sm leading-relaxed text-muted">
              {s.licence && (
                <>
                  Licence:{" "}
                  <a href={s.licence.url} rel="noopener license">
                    {s.licence.name}
                  </a>
                  .{" "}
                </>
              )}
              {s.terms}
            </p>
          </li>
        ))}
      </ul>

      <h2 className="mb-2 mt-10 text-xl font-bold">Everything else</h2>
      <p className="m-0 text-[15px] leading-relaxed">
        Franchise write-ups and notes are by the canon team, and chronological orders go live only after an editor approves them. Works without
        a cover show a placeholder until licensed artwork is added. See also the <Link href="/privacy">privacy policy</Link>.
      </p>
    </main>
  );
}
