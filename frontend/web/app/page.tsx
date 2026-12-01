import Link from "next/link";
import { MEDIA_COLORS, MEDIA_PLURALS, MEDIA_TYPES, type MediaType } from "@canon/core";
import { FeedCard } from "../components/FeedCard";
import { FollowUserButton } from "../components/FollowUserButton";
import { SignedOutHome } from "../components/SignedOutHome";
import { MediumNav } from "../components/MediumNav";
import { UpNextPanel } from "../components/UpNextPanel";
import { Avatar } from "../components/ui";
import { api, personalApi } from "../lib/api";
import { getMe } from "../lib/session";

type Props = { searchParams: Promise<{ medium?: string; before?: string }> };

export default async function HomePage({ searchParams }: Props) {
  const sp = await searchParams;
  // undefined = the API is down (the feed below shows that); null = signed out.
  const me = await getMe().catch(() => undefined);
  if (me === null) return <SignedOutHome franchises={await api.listFranchises().catch(() => null)} />;
  const medium = (MEDIA_TYPES as readonly string[]).includes(sp.medium ?? "") ? (sp.medium as MediaType) : undefined;
  const [feed, upNext, updates, people] = await Promise.all([
    personalApi.feed({ medium, before: sp.before }).catch(() => null),
    personalApi.upNext().catch(() => []),
    personalApi.franchiseUpdates().catch(() => []),
    personalApi.suggestions().catch(() => []),
  ]);
  const now = new Date().toISOString();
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
            <p className="mt-6 rounded-2xl border border-dashed border-edge p-8 text-center">
              Can&apos;t reach the API. Is it running? Try <code>pnpm dev</code> from the repo root.
            </p>
          )}
          {feed && items.length === 0 && (
            <div className="mt-6 rounded-2xl border border-dashed border-edge p-8 text-center">
              <div className="text-[17px] font-semibold">Nothing in {medium ? MEDIA_PLURALS[medium] : "your feed"} yet</div>
              <div className="mt-1.5 text-sm text-muted">
                Follow a few people who are into it, or <Link href="/">switch back to All</Link>.
              </div>
            </div>
          )}
          {items.map((item) => (
            <FeedCard key={`${item.kind}-${item.id}`} item={item} now={now} />
          ))}
          {feed?.nextCursor && (
            <Link
              href={`/?${new URLSearchParams({ ...(medium && { medium }), before: feed.nextCursor }).toString()}`}
              className="mt-6 inline-flex h-12 items-center rounded-[10px] border border-ink px-[22px] text-[15px] font-semibold no-underline"
            >
              Older updates
            </Link>
          )}
        </section>

        <aside className="flex flex-[1_1_300px] flex-col gap-7">
          <UpNextPanel cards={upNext} />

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

          {people.length > 0 && (
            <section aria-labelledby="h-sugg" className="border-t border-line pt-6">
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
            </section>
          )}
        </aside>
      </main>
    </>
  );
}
