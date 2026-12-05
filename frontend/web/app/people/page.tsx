import type { Metadata } from "next";
import { PeopleList } from "../../components/PeopleList";
import { personalApi } from "../../lib/api";
import { getMe } from "../../lib/session";

type Props = { searchParams: Promise<{ q?: string }> };

/** The longest name the API searches for (usernames and display names are shorter). */
const MAX_QUERY = 64;

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const q = ((await searchParams).q ?? "").trim();
  return { title: q ? `People: "${q}"` : "Find people", robots: { index: false } };
}

export default async function PeoplePage({ searchParams }: Props) {
  const q = ((await searchParams).q ?? "").trim();
  // "@ayush" and "ayush" find the same person; the API ignores the "@" too.
  const query = q.replace(/^@+/, "").trim().slice(0, MAX_QUERY);
  // personalApi forwards the sign-in cookie, so results say who you already follow.
  const [results, me] = await Promise.all([
    query ? personalApi.people(query).catch(() => null) : Promise.resolve(undefined),
    getMe().catch(() => null),
  ]);

  return (
    <main className="mx-auto max-w-[720px] px-6 pb-16 pt-8">
      <h1 className="m-0 text-[30px] font-bold tracking-[-0.025em]">Find people</h1>
      <p className="mt-1.5 text-sm text-muted">Search by name or @username, then follow them to see what they log.</p>
      <form action="/people" role="search" className="mt-6 flex gap-2">
        <label className="sr-only" htmlFor="people-q">
          Name or username
        </label>
        <input
          id="people-q"
          name="q"
          type="search"
          required
          maxLength={MAX_QUERY}
          defaultValue={q}
          autoFocus={!q}
          autoComplete="off"
          placeholder="Name or @username"
          className="h-12 min-w-0 flex-1 rounded-full border border-line-strong bg-surface px-5 shadow-[var(--elev-pill)] outline-none placeholder:text-muted focus:border-edge focus:shadow-[var(--elev-pill-hover)]"
        />
        <button className="h-12 rounded-full bg-accent px-6 font-semibold text-on-accent hover:bg-accent-hover">Search</button>
      </form>

      {results === null && <p className="mt-6 text-muted">Search is unavailable right now.</p>}
      {results?.length === 0 && (
        <p className="mt-6 text-muted">No one matches &ldquo;{q}&rdquo;. Check the spelling, or try their exact @username.</p>
      )}
      {results && results.length > 0 && (
        <div className="mt-6">
          <PeopleList people={results} meId={me?.id ?? null} />
        </div>
      )}
    </main>
  );
}
