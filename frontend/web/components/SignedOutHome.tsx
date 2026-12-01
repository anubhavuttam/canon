import Link from "next/link";
import { MEDIA_COLORS, MEDIA_PLURALS, MEDIA_TYPES, type FranchiseSummary } from "@canon/core";

/** Home page for visitors who aren't signed in: what canon is, and the way in. */
export function SignedOutHome({ franchises }: { franchises: FranchiseSummary[] | null }) {
  return (
    <main className="mx-auto max-w-[1120px] px-6 pb-16 pt-14">
      <section className="max-w-[640px]">
        <h1 className="m-0 text-[40px] font-extrabold leading-[1.1] tracking-[-0.8px]">
          Every version of the stories you love, in one place.
        </h1>
        <p className="mb-0 mt-4 text-[17px] text-muted">
          Log and rate the games, shows, films, anime, manga, comics and books of a franchise. See where to start, track
          how far you are, and find out what&apos;s next.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link
            href="/sign-up"
            className="inline-flex h-12 items-center rounded-xl bg-accent px-6 text-[15px] font-semibold text-white no-underline hover:text-white hover:opacity-90"
          >
            Create an account
          </Link>
          <Link href="/sign-in" className="inline-flex h-12 items-center rounded-xl border border-ink px-6 text-[15px] font-semibold no-underline">
            Sign in
          </Link>
        </div>
        <ul aria-label="Mediums" className="m-0 mt-8 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 text-sm text-muted">
          {MEDIA_TYPES.map((m) => (
            <li key={m} className="flex items-center gap-2">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[3px]" style={{ background: MEDIA_COLORS[m] }} />
              {MEDIA_PLURALS[m]}
            </li>
          ))}
        </ul>
      </section>

      {franchises && franchises.length > 0 && (
        <section aria-labelledby="h-browse" className="mt-14">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 id="h-browse" className="m-0 text-[22px] font-bold">Browse franchises</h2>
            <Link href="/franchises" className="text-sm font-semibold">See all</Link>
          </div>
          <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {franchises.slice(0, 6).map((f) => (
              <li key={f.id}>
                <Link href={`/franchise/${f.slug}`} className="block rounded-2xl border border-line-strong p-5 no-underline shadow-sm transition hover:shadow-md">
                  <div className="text-lg font-bold">{f.name}</div>
                  <div className="text-sm text-muted">{f.workCount} works</div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
