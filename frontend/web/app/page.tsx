import Link from "next/link";
import { MEDIA_COLORS, MEDIA_PLURALS, MEDIA_TYPES, starAverage, type FeedItem, type MediaType } from "@canon/core";
import { FeedCard } from "../components/FeedCard";
import { FindPeople } from "../components/FindPeople";
import { FollowUserButton } from "../components/FollowUserButton";
import { SignedOutHome } from "../components/SignedOutHome";
import { MediumNav } from "../components/MediumNav";
import { UpNextPanel } from "../components/UpNextPanel";
import { Avatar, timeAgo } from "../components/ui";
import { api, personalApi } from "../lib/api";
import { getMe } from "../lib/session";

type Props = { searchParams: Promise<{ medium?: string; before?: string }> };

/** Feed actions are written as "<user> <action>"; in your own list they start the line instead. */
const yourAction = (action: string) => {
  const own = action.replace(/^wants to /, "want to ");
  return own.charAt(0).toUpperCase() + own.slice(1);
};

/** "2 h ago · ★ 4.0 · 3 likes · 1 comment" for a row in Your activity. */
function activityDetail(item: FeedItem, now: Date): string {
  return [
    timeAgo(item.createdAt, now),
    item.rating != null && starAverage(item.rating),
    item.likes > 0 && `${item.likes} ${item.likes === 1 ? "like" : "likes"}`,
    item.comments > 0 && `${item.comments} ${item.comments === 1 ? "comment" : "comments"}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export default async function HomePage({ searchParams }: Props) {
  const sp = await searchParams;
  // undefined = the API is down (the feed below shows that); null = signed out.
  const me = await getMe().catch(() => undefined);
  if (me === null) return <SignedOutHome franchises={await api.listFranchises().catch(() => null)} />;
  const medium = (MEDIA_TYPES as readonly string[]).includes(sp.medium ?? "") ? (sp.medium as MediaType) : undefined;
  // When the API didn't answer the sign-in check, these would only wait to fail the same way.
  const [feed, mine, upNext, updates, people] =
    me === undefined
      ? [null, null, [], [], []]
      : await Promise.all([
          personalApi.feed({ medium, before: sp.before }).catch(() => null),
          personalApi.feed({ scope: "mine", limit: 5 }).catch(() => null),
          personalApi.upNext().catch(() => []),
          personalApi.franchiseUpdates().catch(() => []),
          personalApi.suggestions().catch(() => []),
        ]);
  const nowDate = new Date();
  const now = nowDate.toISOString();
  const items = feed?.items ?? [];

  return (
    <>
      <MediumNav label="Filter feed by medium" active={medium} href={(m) => (m ? `/?medium=${m}` : "/")} />
      <main className="mx-auto flex max-w-[1120px] flex-wrap items-start gap-14 px-6 pb-16 pt-8">
        <section aria-labelledby="h-feed" className="min-w-0 flex-[999_1_560px]">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h1 id="h-feed" className="m-0 text-[26px] font-bold">
              From people you follow
            </h1>
            <span className="text-sm text-muted">
              {items.length} {items.length === 1 ? "update" : "updates"}
              {medium ? ` in ${MEDIA_PLURALS[medium]}` : ""}
            </span>
          </div>
          {feed === null && (
            <p className="mt-6 rounded-2xl bg-soft p-8 text-center">
              Can&apos;t reach the API. Is it running? Try <code>pnpm dev</code> from the repo root.
            </p>
          )}
          {feed && items.length === 0 && (
            <div className="mt-6 rounded-2xl bg-soft p-8 text-center">
              <div className="text-[17px] font-semibold">Nothing in {medium ? MEDIA_PLURALS[medium] : "your feed"} yet</div>
              <div className="mt-1.5 text-sm text-muted">
                {medium ? (
                  <>
                    <Link href="/people">Follow a few people</Link> who are into it, or <Link href="/">switch back to All</Link>.
                  </>
                ) : (
                  <>
                    <Link href="/people">Follow a few people</Link> and what they log shows up here.
                  </>
                )}
              </div>
            </div>
          )}
          {items.map((item) => (
            <FeedCard key={`${item.kind}-${item.id}`} item={item} now={now} />
          ))}
          {feed?.nextCursor && (
            <Link
              href={`/?${new URLSearchParams({ ...(medium && { medium }), before: feed.nextCursor }).toString()}`}
              className="mt-6 inline-flex h-12 items-center rounded-lg bg-surface inset-ring inset-ring-ink px-6 text-[15px] font-semibold no-underline hover:bg-soft"
            >
              Older updates
            </Link>
          )}
        </section>

        <aside className="flex flex-[1_1_300px] flex-col gap-7">
          <UpNextPanel cards={upNext} />

          {me && mine && (
            <section aria-labelledby="h-yours">
              <h2 id="h-yours" className="mb-3.5 mt-0 text-lg font-bold">
                Your activity
              </h2>
              {mine.items.length === 0 ? (
                <p className="m-0 text-sm text-muted">
                  Nothing logged yet. <Link href="/log">Log something</Link> and it shows up here.
                </p>
              ) : (
                <>
                  <div className="flex flex-col gap-3.5">
                    {mine.items.map((item) => (
                      <Link key={`${item.kind}-${item.id}`} href={item.targetHref} className="flex gap-3 no-underline">
                        <span aria-hidden="true" className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: MEDIA_COLORS[item.medium] }} />
                        <div className="min-w-0">
                          <div className="text-sm">
                            {yourAction(item.action)} <span className="font-semibold">{item.target}</span>
                          </div>
                          <div className="text-[13px] text-muted">{activityDetail(item, nowDate)}</div>
                        </div>
                      </Link>
                    ))}
                  </div>
                  <Link href={`/u/${me.username}`} className="mt-3 inline-block text-sm font-semibold">
                    See all on your profile
                  </Link>
                </>
              )}
            </section>
          )}

          {updates.length > 0 && (
            <section aria-labelledby="h-news">
              <h2 id="h-news" className="mb-3.5 mt-0 text-lg font-bold">
                Franchises you follow
              </h2>
              <div className="flex flex-col gap-3.5">
                {updates.map((u) => (
                  <Link key={u.franchise.slug} href={`/franchise/${u.franchise.slug}`} className="flex gap-3 no-underline">
                    <span aria-hidden="true" className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: MEDIA_COLORS[u.medium] }} />
                    <div>
                      <div className="text-sm font-semibold">{u.title}</div>
                      <div className="text-[13px] text-muted">{u.detail}</div>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Always there when signed in, so following someone from Find people (which refreshes
              the page and can empty the suggestions) doesn't remove the search box mid-use. */}
          {me && (
            <section
              aria-labelledby={people.length > 0 ? "h-sugg" : undefined}
              aria-label={people.length > 0 ? undefined : "Find people"}
              className="border-t border-line pt-6"
            >
              {people.length > 0 && (
                <>
                  <h2 id="h-sugg" className="mb-3.5 mt-0 text-lg font-bold">
                    People with your taste
                  </h2>
                  {people.map((p) => (
                    <div key={p.id} className="flex items-center gap-3 py-2">
                      <Avatar user={p} size={40} />
                      <div className="min-w-0 flex-1">
                        <Link href={`/u/${p.username}`} className="text-sm font-semibold no-underline">
                          {p.username}
                        </Link>
                        <div className="text-[13px] text-muted">{p.why}</div>
                      </div>
                      <FollowUserButton username={p.username} following={p.followedByMe} />
                    </div>
                  ))}
                </>
              )}
              <FindPeople meId={me.id} />
            </section>
          )}
        </aside>
      </main>
    </>
  );
}
