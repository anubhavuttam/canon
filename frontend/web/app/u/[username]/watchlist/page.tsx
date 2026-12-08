import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MEDIA_LABELS, MEDIA_PLURALS, MEDIA_TYPES, describeUnits, type MediaType } from "@canon/core";
import { ArtTile } from "../../../../components/ui";
import { personalApi } from "../../../../lib/api";
import { loadProfile } from "../../../../lib/loaders";

type Props = { params: Promise<{ username: string }>; searchParams: Promise<{ medium?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  const p = await loadProfile(username).catch(() => null);
  return { title: p ? `Watchlist · ${p.user.displayName ?? p.user.username}` : "Watchlist" };
}

/** Everything someone plans to watch, read or play: their entries with the "planned" status. */
export default async function WatchlistPage({ params, searchParams }: Props) {
  const [{ username }, sp] = await Promise.all([params, searchParams]);
  const medium = (MEDIA_TYPES as readonly string[]).includes(sp.medium ?? "") ? (sp.medium as MediaType) : undefined;
  const [profile, planned] = await Promise.all([
    loadProfile(username),
    personalApi.loggedWorks(username, { medium, status: "planned" }).catch(() => null),
  ]);
  if (!profile) notFound();

  const { user } = profile;
  const own = profile.isMe;
  const href = (m?: MediaType) => `/u/${user.username}/watchlist${m ? `?medium=${m}` : ""}`;

  return (
    <main className="mx-auto max-w-[1120px] px-6 pb-16 pt-8">
      <p className="m-0 text-sm text-muted">
        <Link href={`/u/${user.username}`}>@{user.username}</Link>
      </p>
      <h1 className="mb-0 mt-1 text-[28px] font-bold">{own ? "Your watchlist" : "Watchlist"}</h1>
      <p className="mb-0 mt-1.5 text-[15px] text-muted">
        {own ? "What you plan to watch, read and play" : "What they plan to watch, read and play"}, most recently added first.
      </p>

      {/* One line of chips that scrolls sideways when it doesn't fit (p-1/-m-1 keeps focus rings visible). */}
      <div className="-mx-1 mb-5 mt-5 flex gap-1.5 overflow-x-auto p-1">
        {[undefined, ...MEDIA_TYPES].map((m) => (
          <Link
            key={m ?? "all"}
            href={href(m)}
            scroll={false}
            aria-current={m === medium ? "page" : undefined}
            className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold no-underline ${m === medium ? "bg-ink text-paper hover:text-paper" : "inset-ring inset-ring-line-strong hover:inset-ring-ink"}`}
          >
            {m ? MEDIA_PLURALS[m] : "All"}
          </Link>
        ))}
      </div>

      {planned === null ? (
        <p className="text-sm text-accent-fg">Couldn&apos;t load the watchlist. Try again in a moment.</p>
      ) : planned.length === 0 ? (
        <div className="rounded-2xl bg-soft p-8 text-center">
          <p className="m-0 text-[15px] text-muted">
            {medium ? (
              <>
                No {MEDIA_PLURALS[medium].toLowerCase()} here. <Link href={href()}>See everything</Link>
              </>
            ) : own ? (
              <>
                Nothing here yet. When you log a work, choose &ldquo;Plan to watch&rdquo; (or read, or play) and it shows up here.{" "}
                <Link href="/log">Log something</Link>
              </>
            ) : (
              "Nothing here yet."
            )}
          </p>
        </div>
      ) : (
        <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-4 gap-y-6 p-0">
          {planned.map(({ work }) => (
            <li key={work.id}>
              <Link href={`/work/${work.slug}`} className="flex flex-col gap-1.5 no-underline">
                <ArtTile work={work} titleSize={13} className="aspect-[2/3]" />
                <span className="truncate text-sm font-semibold" title={work.title}>
                  {work.title}
                </span>
                <span className="text-[13px] text-muted">
                  {[MEDIA_LABELS[work.type], work.releaseYear, describeUnits(work.progressUnit, work.totalUnits)].filter(Boolean).join(" · ")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
