import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  MEDIA_LABELS,
  MEDIA_PLURALS,
  MEDIA_TYPES,
  describeProgress,
  starAverage,
  statusLabel,
  type MediaType,
} from "@canon/core";
import { FollowUserButton } from "../../../components/FollowUserButton";
import { ActivityChart, TimeSplit } from "../../../components/StatsCharts";
import { ArtTile, Avatar, MediumChip } from "../../../components/ui";
import { personalApi } from "../../../lib/api";
import { loadProfile } from "../../../lib/loaders";

type Props = { params: Promise<{ username: string }>; searchParams: Promise<{ range?: string; medium?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  const p = await loadProfile(username).catch(() => null);
  return { title: p ? `${p.user.displayName ?? p.user.username} (@${p.user.username})` : "Profile" };
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export default async function ProfilePage({ params, searchParams }: Props) {
  const [{ username }, sp] = await Promise.all([params, searchParams]);
  const range = sp.range === "all" ? "all" : "year";
  const medium = (MEDIA_TYPES as readonly string[]).includes(sp.medium ?? "") ? (sp.medium as MediaType) : undefined;
  const year = new Date().getFullYear();
  const [profile, stats, logged, lists] = await Promise.all([
    loadProfile(username),
    personalApi.stats(username, { range, year }).catch(() => null),
    personalApi.loggedWorks(username, { medium }).catch(() => []),
    personalApi.lists(username).catch(() => []),
  ]);
  if (!profile) notFound();

  const { user, counts } = profile;
  const name = user.displayName ?? user.username;
  const since = new Date(user.memberSince).getFullYear();
  const own = profile.isMe;
  const dist = stats?.ratingDistribution ?? [0, 0, 0, 0, 0];
  const distMax = Math.max(1, ...dist);
  const tab = (r: "year" | "all") => `/u/${user.username}${r === "all" ? "?range=all" : ""}`;

  return (
    <main className="mx-auto flex max-w-[1120px] flex-wrap items-start gap-14 px-6 pb-16 pt-10">
      <aside className="flex max-w-[360px] flex-[1_1_300px] flex-col gap-7">
        <div className="flex items-center gap-6 rounded-[20px] bg-surface p-7 shadow-[var(--elev-card)] dark:ring-1 dark:ring-line">
          <div className="flex flex-1 flex-col items-center gap-2">
            <Avatar user={user} size={96} />
            <h1 className="m-0 text-[26px] font-extrabold">{name}</h1>
            <div className="text-[13px] text-muted">
              @{user.username} · since {since}
            </div>
          </div>
          <dl className="m-0 flex min-w-24 flex-col tabular-nums">
            <div className="border-b border-line-strong pb-2.5">
              <dd className="m-0 text-[22px] font-extrabold">{counts.logged.toLocaleString("en-US")}</dd>
              <dt className="text-[11px] font-semibold">Logged</dt>
            </div>
            <div className="border-b border-line-strong py-2.5">
              <dd className="m-0 text-[22px] font-extrabold">{counts.reviews.toLocaleString("en-US")}</dd>
              <dt className="text-[11px] font-semibold">Reviews</dt>
            </div>
            <Link href={`/u/${user.username}/followers`} className="border-b border-line-strong py-2.5 no-underline">
              <dd className="m-0 text-[22px] font-extrabold">{counts.followers.toLocaleString("en-US")}</dd>
              <dt className="text-[11px] font-semibold">Followers</dt>
            </Link>
            <Link href={`/u/${user.username}/following`} className="pt-2.5 no-underline">
              <dd className="m-0 text-[22px] font-extrabold">{counts.following.toLocaleString("en-US")}</dd>
              <dt className="text-[11px] font-semibold">Following</dt>
            </Link>
          </dl>
        </div>

        <div className="flex gap-2">
          {own ? (
            <>
              <Link href="/settings" className="flex h-12 flex-1 items-center justify-center rounded-full bg-accent text-[15px] font-semibold text-on-accent no-underline hover:text-on-accent hover:bg-accent-hover">
                Edit profile
              </Link>
              <Link href={`/u/${user.username}/year/${year}`} className="flex h-12 flex-1 items-center justify-center rounded-full bg-ink/[.06] text-[15px] font-semibold no-underline hover:bg-ink/[.1]">
                {year} in review
              </Link>
            </>
          ) : (
            <>
              <FollowUserButton username={user.username} following={profile.followedByMe} size="lg" variant="accent" />
              <Link href={`/u/${user.username}/compare`} className="flex h-12 flex-1 items-center justify-center rounded-full bg-ink/[.06] text-[15px] font-semibold no-underline hover:bg-ink/[.1]">
                Compare taste
              </Link>
            </>
          )}
        </div>
        {user.bio && <p className="m-0 text-[15px] leading-relaxed">{user.bio}</p>}

        <div>
          <h2 className="mb-3.5 mt-0 text-[17px] font-bold">Favourite four</h2>
          {profile.favourites.length ? (
            <div className="grid grid-cols-4 gap-2">
              {profile.favourites.map((w) => (
                <div key={w.id} className="flex flex-col gap-1.5">
                  <ArtTile work={w} badge={null} titleSize={11} rounded="rounded-lg" className="aspect-[2/3]" />
                  <span className="text-[11px] text-muted">{MEDIA_LABELS[w.type]}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="m-0 text-sm text-muted">{own ? <Link href="/settings">Pick your favourite four</Link> : "None picked yet."}</p>
          )}
        </div>

        {profile.franchises.length > 0 && (
          <div className="border-t border-line pt-6">
            <h2 className="mb-3.5 mt-0 text-[17px] font-bold">Franchises across mediums</h2>
            <div className="flex flex-col gap-4">
              {profile.franchises.map((f) => (
                <Link key={f.slug} href={`/franchise/${f.slug}`} className="flex flex-col gap-2 no-underline">
                  <span className="flex justify-between gap-2">
                    <span className="text-[15px] font-semibold">{f.name}</span>
                    <span className="text-[13px] text-muted">
                      {f.done} of {f.total}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-1.5">
                    {f.media.map((m) => (
                      <MediumChip key={m} type={m} label={MEDIA_PLURALS[m]} />
                    ))}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-11">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="m-0 text-[30px] font-bold tracking-[-0.025em]">
              {range === "year" ? `${own ? "Your" : `${name}'s`} ${year} so far` : "All time"}
            </h2>
            <p className="mt-1.5 text-[15px] text-muted">
              {stats
                ? `${stats.worksLogged} works logged ${range === "year" ? "since January" : `since ${stats.since ? stats.since.slice(0, 4) : since}`}`
                : "Stats unavailable"}
            </p>
          </div>
          <nav aria-label="Time range" className="flex rounded-full bg-ink/[.06] p-1">
            {(["year", "all"] as const).map((r) => (
              <Link
                key={r}
                href={tab(r)}
                scroll={false}
                aria-current={range === r ? "page" : undefined}
                className={`flex h-10 items-center rounded-full px-[18px] text-sm font-semibold no-underline ${range === r ? "bg-ink text-paper hover:text-paper" : ""}`}
              >
                {r === "year" ? year : "All time"}
              </Link>
            ))}
          </nav>
        </div>

        {stats && (
          <>
            <TimeSplit stats={stats} />
            <ActivityChart stats={stats} />

            <section className="flex flex-wrap gap-10 border-t border-line pt-9">
              <div className="flex-[1_1_280px]">
                <h2 className="mb-1 mt-0 text-xl font-bold">How {own ? "you rate" : `${name} rates`}</h2>
                <p className="mb-[18px] mt-0 text-sm text-muted">
                  {stats.averageRating != null ? `Average ${starAverage(stats.averageRating)}` : "Nothing rated in this period"}
                </p>
                <div className="flex flex-col gap-2.5">
                  {[4, 3, 2, 1, 0].map((i) => (
                    <div key={i} className="flex items-center gap-3 text-sm tabular-nums">
                      <span className="flex-[0_0_34px]">{i + 1} ★</span>
                      <span title={`${i + 1} stars: ${dist[i]}`} className="flex h-2.5 flex-1">
                        <span className="block h-full rounded-r bg-chart" style={{ width: `${(dist[i]! / distMax) * 100}%` }} />
                      </span>
                      <span className="flex-[0_0_34px] text-right text-muted">{dist[i]}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex-[1_1_280px]">
                <div className="mb-[18px] flex items-baseline justify-between gap-3">
                  <h2 className="m-0 text-xl font-bold">Recent diary</h2>
                  <Link href={`/u/${user.username}/diary`} className="text-sm font-semibold">
                    {own ? "See all and edit" : "See all"}
                  </Link>
                </div>
                {stats.diary.length === 0 && <p className="text-sm text-muted">Nothing logged yet.</p>}
                <ol className="m-0 flex list-none flex-col p-0">
                  {stats.diary.map((e) => (
                    <li key={e.id} className="flex items-center gap-3.5 border-b border-line py-2.5">
                      <span className="w-10 flex-none text-center">
                        <span className="block text-[11px] font-bold text-muted">{MONTHS[Number(e.loggedOn.slice(5, 7)) - 1]}</span>
                        <span className="block text-lg font-extrabold">{Number(e.loggedOn.slice(8, 10))}</span>
                      </span>
                      <ArtTile work={e.work} badge={null} showTitle={false} rounded="rounded" className="h-12 w-8 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{e.work.title}</span>
                        <span className="block truncate text-[13px] text-muted">{e.what}</span>
                      </span>
                      <span className="whitespace-nowrap text-sm">{e.rating != null ? starAverage(e.rating) : "–"}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </section>
          </>
        )}

        {(lists.length > 0 || own) && (
          <section aria-labelledby="h-lists" className="border-t border-line pt-9">
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h2 id="h-lists" className="m-0 text-xl font-bold">
                Lists
              </h2>
              {own && (
                <Link href="/lists/new" className="text-sm font-semibold">
                  New list
                </Link>
              )}
            </div>
            {lists.length === 0 ? (
              <div className="rounded-2xl bg-soft p-8 text-center">
                <p className="m-0 text-[15px] text-muted">
                  No lists yet. <Link href="/lists/new">Make a list</Link>: a watch order, your favourites, where to start.
                </p>
              </div>
            ) : (
              <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4 p-0">
                {lists.map((l) => (
                  <li key={l.id}>
                    <Link href={`/lists/${l.id}`} className="block rounded-2xl border border-line p-4 no-underline hover:border-line-strong hover:shadow-[var(--elev-card)]">
                      <div className="grid grid-cols-4 gap-2">
                        {l.works.map((w) => (
                          <ArtTile key={w.id} work={w} badge={null} titleSize={10} rounded="rounded-lg" className="aspect-[2/3]" />
                        ))}
                      </div>
                      <div className="mt-3 truncate text-[15px] font-semibold">{l.title}</div>
                      <div className="mt-0.5 truncate text-[13px] text-muted">
                        {l.itemCount} {l.itemCount === 1 ? "work" : "works"}
                        {l.description ? ` · ${l.description}` : ""}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section aria-labelledby="h-logged" className="border-t border-line pt-9">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 id="h-logged" className="m-0 text-xl font-bold">
              Everything logged
            </h2>
            <Link href={`/u/${user.username}/watchlist`} className="text-sm font-semibold">
              {own ? "Your watchlist" : "Watchlist"}
            </Link>
          </div>
          {/* One line of chips that scrolls sideways when it doesn't fit (p-1/-m-1 keeps focus rings visible). */}
          <div className="-m-1 mb-4 flex gap-1.5 overflow-x-auto p-1">
            {[undefined, ...MEDIA_TYPES].map((m) => (
              <Link
                key={m ?? "all"}
                href={`/u/${user.username}?${new URLSearchParams({ ...(range === "all" && { range }), ...(m && { medium: m }) }).toString()}#h-logged`}
                scroll={false}
                aria-current={m === medium ? "page" : undefined}
                className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold no-underline ${m === medium ? "bg-ink text-paper hover:text-paper" : "bg-ink/[.06] hover:bg-ink/[.1]"}`}
              >
                {m ? MEDIA_PLURALS[m] : "All"}
              </Link>
            ))}
          </div>
          {logged.length === 0 ? (
            <p className="text-muted">Nothing here yet.</p>
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-x-4 gap-y-6">
              {logged.map(({ work, entry }) => (
                <li key={work.id} className="flex flex-col gap-1.5">
                  <ArtTile work={work} titleSize={13} className="aspect-[2/3]" />
                  <span className="truncate text-sm font-semibold" title={work.title}>
                    {work.title}
                  </span>
                  <span className="text-[13px] text-muted">
                    {entry.status === "in_progress" && entry.progress > 0
                      ? describeProgress(work.progressUnit, entry.progress, work.totalUnits)
                      : statusLabel(entry.status, work.type)}
                    {entry.rating != null && ` · ${starAverage(entry.rating)}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
