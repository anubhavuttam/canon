import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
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
import { SpoilerText } from "../../../components/SpoilerText";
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

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-11-23" → "23 Nov 2026". */
const longDate = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

/** A 0–100 score as star glyphs, "★★★★½", with the number for screen readers. */
function Stars({ score, className = "" }: { score: number; className?: string }) {
  const halves = Math.round(score / 10);
  return (
    <span className={`whitespace-nowrap tracking-[0.05em] ${className}`}>
      <span aria-hidden="true">
        {"★".repeat(Math.floor(halves / 2))}
        {halves % 2 ? "½" : ""}
      </span>
      <span className="sr-only">Rated {halves / 2} out of 5</span>
    </span>
  );
}

/** The watchlist's covers overlap, the first on top. */
const STACK = ["z-[5]", "z-[4]", "z-[3]", "z-[2]", "z-[1]"];

const SECTION_LINK = "text-xs font-semibold uppercase tracking-[0.06em] text-muted no-underline hover:text-ink";

/** A titled block of the profile: a small capitalised heading over a rule, with an optional link on the right. */
function Section({ id, title, aside, className = "", children }: { id: string; title: string; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={`scroll-mt-6 ${className}`}>
      <div className="mb-3.5 flex items-baseline justify-between gap-3 border-b border-line pb-2">
        <h2 id={id} className="m-0 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export default async function ProfilePage({ params, searchParams }: Props) {
  const [{ username }, sp] = await Promise.all([params, searchParams]);
  const range = sp.range === "all" ? "all" : "year";
  const medium = (MEDIA_TYPES as readonly string[]).includes(sp.medium ?? "") ? (sp.medium as MediaType) : undefined;
  const year = new Date().getFullYear();
  const [profile, yearStats, allStats, entries, filtered, planned, lists, diary] = await Promise.all([
    loadProfile(username),
    personalApi.stats(username, { range: "year", year }).catch(() => null),
    personalApi.stats(username, { range: "all" }).catch(() => null),
    personalApi.loggedWorks(username).catch(() => []),
    medium ? personalApi.loggedWorks(username, { medium }).catch(() => []) : null,
    personalApi.loggedWorks(username, { status: "planned" }).catch(() => []),
    personalApi.lists(username).catch(() => []),
    personalApi.diary(username).catch(() => null),
  ]);
  if (!profile) notFound();

  const { user, counts } = profile;
  const name = user.displayName ?? user.username;
  const since = new Date(user.memberSince).getFullYear();
  const own = profile.isMe;
  const base = `/u/${user.username}`;
  const stats = range === "all" ? allStats : yearStats;
  const logged = filtered ?? entries;
  const recent = entries.filter((e) => e.entry.status !== "planned").slice(0, 4);
  const diaryEntries = diary?.entries ?? [];
  const reviews = diaryEntries.filter((e) => e.review).slice(0, 3);
  const dist = allStats?.ratingDistribution ?? [0, 0, 0, 0, 0];
  const rated = dist.reduce((a, b) => a + b, 0);
  const distMax = Math.max(1, ...dist);
  const showLists = lists.length > 0 || own;
  const rangeHref = (r: "year" | "all") => `${base}${r === "all" ? "?range=all" : ""}#h-stats`;

  const headerStats: { label: string; value: number | undefined; href?: string }[] = [
    { label: "Logged", value: counts.logged },
    { label: "This year", value: yearStats?.worksLogged },
    { label: "Reviews", value: counts.reviews },
    { label: "Following", value: counts.following, href: `${base}/following` },
    { label: "Followers", value: counts.followers, href: `${base}/followers` },
  ];
  const tabs = [
    { label: "Profile", href: base, current: true },
    { label: "Diary", href: `${base}/diary` },
    { label: "Watchlist", href: `${base}/watchlist` },
    ...(showLists ? [{ label: "Lists", href: `${base}#h-lists` }] : []),
    { label: `${year} in review`, href: `${base}/year/${year}` },
  ];

  return (
    <main className="mx-auto max-w-[1120px] px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
      <header className="flex flex-wrap items-center justify-between gap-x-10 gap-y-6">
        <div className="flex min-w-0 flex-[1_1_420px] items-center gap-5">
          <Avatar user={user} size={88} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h1 className="m-0 text-[26px] font-extrabold leading-tight tracking-[-0.02em] sm:text-[28px]">{name}</h1>
              {own ? (
                <Link href="/settings" className="flex h-9 items-center rounded-full bg-ink/[.06] px-3.5 text-[13px] font-bold no-underline hover:bg-ink/[.1]">
                  Edit profile
                </Link>
              ) : (
                <span className="flex gap-2">
                  <FollowUserButton username={user.username} following={profile.followedByMe} variant="accent" />
                  <Link href={`${base}/compare`} className="flex h-10 items-center rounded-full bg-ink/[.06] px-3.5 text-[13px] font-bold no-underline hover:bg-ink/[.1]">
                    Compare taste
                  </Link>
                </span>
              )}
            </div>
            <p className="mb-0 mt-1 text-[13px] text-muted">
              @{user.username} · since {since}
            </p>
            {user.bio && <p className="mb-0 mt-2.5 max-w-[60ch] text-[15px] leading-relaxed">{user.bio}</p>}
          </div>
        </div>
        <dl className="m-0 grid w-full grid-cols-5 tabular-nums sm:flex sm:w-auto">
          {headerStats.map((s) => {
            const value = s.value == null ? "–" : s.value.toLocaleString("en-US");
            return (
              <div key={s.label} className="flex flex-col-reverse items-center border-l border-line px-1 first:border-l-0 sm:px-4 sm:first:pl-0 sm:last:pr-0">
                <dt className="whitespace-nowrap text-[9px] font-semibold uppercase tracking-[0.06em] text-muted sm:text-[10px]">{s.label}</dt>
                <dd className="m-0 text-[22px] font-extrabold leading-tight">
                  {s.href ? (
                    <Link href={s.href} className="no-underline hover:text-accent-fg">
                      {value}
                    </Link>
                  ) : (
                    value
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </header>

      {/* One line of tabs that scrolls sideways when it doesn't fit. */}
      <nav aria-label="Profile" className="mt-8 flex justify-start gap-1 overflow-x-auto rounded-xl border border-line px-2 [scrollbar-width:none] sm:justify-center">
        {tabs.map((t) => (
          <Link
            key={t.label}
            href={t.href}
            aria-current={t.current ? "page" : undefined}
            className={`relative shrink-0 whitespace-nowrap px-3 py-3 text-sm font-semibold no-underline ${
              t.current ? "text-ink after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-accent" : "text-muted hover:text-ink"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <div className="mt-9 flex flex-wrap items-start gap-x-14 gap-y-12">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-11">
          <Section id="h-favourites" title="Favourite four">
            {profile.favourites.length ? (
              <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
                {profile.favourites.map((w) => (
                  <Link key={w.id} href={`/work/${w.slug}`} className="flex flex-col gap-1.5 no-underline" title={w.title}>
                    <ArtTile work={w} badge={null} titleSize={12} rounded="rounded-lg" className="aspect-[2/3] transition-shadow hover:shadow-[var(--elev-card)]" sizes="(max-width: 640px) 25vw, 160px" />
                    <span className="text-[11px] text-muted">{MEDIA_LABELS[w.type]}</span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="m-0 text-sm text-muted">{own ? <Link href="/settings">Pick your favourite four</Link> : "None picked yet."}</p>
            )}
          </Section>

          <Section
            id="h-recent"
            title="Recent activity"
            aside={
              <Link href="#h-logged" className={SECTION_LINK}>
                All
              </Link>
            }
          >
            {recent.length ? (
              <ul className="m-0 grid list-none grid-cols-4 gap-2.5 p-0 sm:gap-3">
                {recent.map(({ work, entry }) => (
                  <li key={work.id}>
                    <Link href={`/work/${work.slug}`} className="flex flex-col gap-1.5 no-underline" title={work.title}>
                      <ArtTile work={work} badge={null} titleSize={12} rounded="rounded-lg" className="aspect-[2/3] transition-shadow hover:shadow-[var(--elev-card)]" sizes="(max-width: 640px) 25vw, 160px" />
                      <span className="truncate text-xs text-muted">
                        {entry.rating != null ? <Stars score={entry.rating} /> : statusLabel(entry.status, work.type)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-sm text-muted">{own ? "Nothing logged yet. Log something to see it here." : "Nothing logged yet."}</p>
            )}
          </Section>

          {reviews.length > 0 && (
            <Section
              id="h-reviews"
              title="Recent reviews"
              aside={
                <Link href={`${base}/diary`} className={SECTION_LINK}>
                  More
                </Link>
              }
            >
              <ul className="m-0 flex list-none flex-col p-0">
                {reviews.map((e) => (
                  <li key={e.id} className="flex gap-4 border-b border-line py-4 first:pt-1 last:border-b-0">
                    <Link href={`/work/${e.work.slug}`} className="shrink-0" tabIndex={-1} aria-hidden="true">
                      <ArtTile work={e.work} badge={null} showTitle={false} rounded="rounded-md" className="h-[84px] w-14" sizes="56px" />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <h3 className="m-0 text-lg font-bold leading-snug">
                        <Link href={`/work/${e.work.slug}`} className="no-underline hover:text-accent-fg">
                          {e.work.title}
                        </Link>
                        {e.work.releaseYear != null && <span className="ml-2 text-[15px] font-normal text-muted">{e.work.releaseYear}</span>}
                      </h3>
                      <p className="mb-0 mt-1 flex flex-wrap items-center gap-x-2.5 text-[13px] text-muted">
                        {e.rating != null && <Stars score={e.rating} className="text-ink" />}
                        <span>
                          {e.what} · {longDate(e.loggedOn)}
                        </span>
                      </p>
                      <div className="mt-2 text-[15px] leading-relaxed [overflow-wrap:anywhere]">
                        <SpoilerText hidden={e.containsSpoilers && !own} label="Contains spoilers: show review">
                          <p className="m-0 line-clamp-4 whitespace-pre-line">{e.review}</p>
                        </SpoilerText>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section
            id="h-stats"
            title={range === "year" ? `${year} so far` : "All time"}
            aside={
              <nav aria-label="Time range" className="flex rounded-full bg-ink/[.06] p-0.5">
                {(["year", "all"] as const).map((r) => (
                  <Link
                    key={r}
                    href={rangeHref(r)}
                    scroll={false}
                    aria-current={range === r ? "page" : undefined}
                    className={`flex h-8 items-center rounded-full px-3.5 text-[13px] font-semibold no-underline ${range === r ? "bg-ink text-paper hover:text-paper" : ""}`}
                  >
                    {r === "year" ? year : "All time"}
                  </Link>
                ))}
              </nav>
            }
          >
            <p className="mb-6 mt-0 text-[15px] text-muted">
              {stats
                ? `${stats.worksLogged} works logged ${range === "year" ? "since January" : `since ${stats.since ? stats.since.slice(0, 4) : since}`}`
                : "Stats unavailable"}
            </p>
            {stats && (
              <div className="flex flex-col gap-11">
                <TimeSplit stats={stats} />
                <ActivityChart stats={stats} />
              </div>
            )}
          </Section>

          {showLists && (
            <Section
              id="h-lists"
              title="Lists"
              aside={
                own && (
                  <Link href="/lists/new" className={SECTION_LINK}>
                    New list
                  </Link>
                )
              }
            >
              {lists.length === 0 ? (
                <div className="rounded-2xl bg-soft p-8 text-center">
                  <p className="m-0 text-[15px] text-muted">
                    No lists yet. <Link href="/lists/new">Make a list</Link>: a watch order, your favourites, where to start.
                  </p>
                </div>
              ) : (
                <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4 p-0">
                  {lists.map((l) => (
                    <li key={l.id}>
                      <Link href={`/lists/${l.id}`} className="block rounded-2xl border border-line p-4 no-underline hover:border-line-strong hover:shadow-[var(--elev-card)]">
                        <div className="grid grid-cols-4 gap-2">
                          {l.works.map((w) => (
                            <ArtTile key={w.id} work={w} badge={null} titleSize={10} rounded="rounded-lg" className="aspect-[2/3]" sizes="96px" />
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
            </Section>
          )}

          <Section id="h-logged" title="Everything logged">
            {/* One line of chips that scrolls sideways when it doesn't fit (p-1/-m-1 keeps focus rings visible). */}
            <div className="-m-1 mb-4 flex gap-1.5 overflow-x-auto p-1">
              {[undefined, ...MEDIA_TYPES].map((m) => (
                <Link
                  key={m ?? "all"}
                  href={`${base}?${new URLSearchParams({ ...(range === "all" && { range }), ...(m && { medium: m }) }).toString()}#h-logged`}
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
              <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-x-4 gap-y-6 p-0">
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
          </Section>
        </div>

        <aside className="flex min-w-0 flex-[1_1_260px] flex-col gap-10 lg:max-w-[280px]">
          <Section
            id="h-watchlist"
            title="Watchlist"
            aside={
              <Link href={`${base}/watchlist`} className={SECTION_LINK} aria-label={own ? "Your watchlist" : "Watchlist"}>
                {planned.length}
              </Link>
            }
          >
            {planned.length ? (
              <Link href={`${base}/watchlist`} tabIndex={-1} aria-hidden="true" className="flex">
                {planned.slice(0, 5).map(({ work }, i) => (
                  <ArtTile
                    key={work.id}
                    work={work}
                    badge={null}
                    showTitle={false}
                    rounded="rounded-md"
                    className={`aspect-[2/3] w-1/4 shrink-0 shadow-[0_0_0_2px_var(--color-paper),2px_0_10px_rgb(0_0_0/0.25)] [&:not(:first-child)]:-ml-[6.25%] ${STACK[i]}`}
                    sizes="64px"
                  />
                ))}
              </Link>
            ) : (
              <p className="m-0 text-sm text-muted">{own ? "Nothing planned yet. Mark something Plan to watch." : "Nothing planned yet."}</p>
            )}
          </Section>

          <Section
            id="h-diary"
            title="Diary"
            aside={
              <Link href={`${base}/diary`} className={SECTION_LINK}>
                {own ? "See all and edit" : "See all"}
              </Link>
            }
          >
            {diaryEntries.length === 0 ? (
              <p className="m-0 text-sm text-muted">Nothing logged yet.</p>
            ) : (
              <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
                {diaryEntries.slice(0, 10).map((e, i, all) => {
                  const month = e.loggedOn.slice(0, 7);
                  const newMonth = i === 0 || all[i - 1]?.loggedOn.slice(0, 7) !== month;
                  return (
                    <li key={e.id} className={`flex items-baseline gap-3 text-sm ${newMonth && i > 0 ? "mt-2" : ""}`}>
                      <span className="w-9 shrink-0 text-center">
                        {newMonth && (
                          <span className="block rounded-[5px] border border-line-strong px-0.5 text-[10px] font-bold uppercase leading-[18px] text-muted">
                            {MONTHS[Number(e.loggedOn.slice(5, 7)) - 1]}
                          </span>
                        )}
                      </span>
                      <span className="w-5 shrink-0 text-right tabular-nums text-muted">{Number(e.loggedOn.slice(8, 10))}</span>
                      <Link href={`/work/${e.work.slug}`} className="min-w-0 flex-1 no-underline hover:text-accent-fg">
                        {e.work.title}
                      </Link>
                      {e.rating != null && <Stars score={e.rating} className="text-xs text-muted" />}
                    </li>
                  );
                })}
              </ol>
            )}
          </Section>

          <Section id="h-ratings" title="Ratings" aside={<span className="text-xs font-semibold tabular-nums text-muted">{rated.toLocaleString("en-US")}</span>}>
            {rated === 0 ? (
              <p className="m-0 text-sm text-muted">Nothing rated yet.</p>
            ) : (
              <>
                <div className="flex items-end gap-2">
                  <span aria-hidden="true" className="text-xs text-muted">
                    ★
                  </span>
                  <div
                    role="img"
                    aria-label={`Ratings: ${dist.map((n, i) => `${i + 1} ${i ? "stars" : "star"}: ${n}`).join(", ")}`}
                    className="flex h-16 flex-1 items-end gap-1 border-b border-line-strong"
                  >
                    {dist.map((n, i) => (
                      <span
                        key={i}
                        title={`${i + 1} ${i ? "stars" : "star"}: ${n}`}
                        className="block flex-1 rounded-t-[3px] bg-chart"
                        style={{ height: `${Math.max(n ? 6 : 2, (n / distMax) * 100)}%`, opacity: n ? 1 : 0.35 }}
                      />
                    ))}
                  </div>
                  <span aria-hidden="true" className="text-xs tracking-[0.05em] text-muted">
                    ★★★★★
                  </span>
                </div>
                <p className="mb-0 mt-2.5 text-[13px] text-muted">
                  {allStats?.averageRating != null ? `Average ${starAverage(allStats.averageRating)}` : ""}
                </p>
              </>
            )}
          </Section>

          {profile.franchises.length > 0 && (
            <Section id="h-franchises" title="Franchises across mediums">
              <div className="flex flex-col gap-4">
                {profile.franchises.map((f) => (
                  <Link key={f.slug} href={`/franchise/${f.slug}`} className="flex flex-col gap-2 no-underline">
                    <span className="flex justify-between gap-2">
                      <span className="text-[15px] font-semibold">{f.name}</span>
                      <span className="shrink-0 text-[13px] text-muted">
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
            </Section>
          )}
        </aside>
      </div>
    </main>
  );
}
