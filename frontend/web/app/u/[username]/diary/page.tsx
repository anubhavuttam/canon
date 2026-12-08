import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { starAverage, type DiaryEntryDto } from "@canon/core";
import { DiaryEntryEditor } from "../../../../components/DiaryEntryEditor";
import { SpoilerText } from "../../../../components/SpoilerText";
import { ArtTile } from "../../../../components/ui";
import { personalApi } from "../../../../lib/api";
import { loadProfile } from "../../../../lib/loaders";

type Props = { params: Promise<{ username: string }>; searchParams: Promise<{ page?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  const p = await loadProfile(username).catch(() => null);
  return { title: p ? `Diary · ${p.user.displayName ?? p.user.username}` : "Diary" };
}

/** The review under a diary line, behind a tap when it has spoilers. Full width, lined up with the title. */
const review = (e: DiaryEntryDto) =>
  e.review && (
    <div className="basis-full pl-[100px] text-[15px] leading-[1.55]">
      <SpoilerText hidden={e.containsSpoilers} label="Contains spoilers: show review">
        <p className="m-0 whitespace-pre-line">{e.review}</p>
      </SpoilerText>
    </div>
  );

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export default async function DiaryPage({ params, searchParams }: Props) {
  const [{ username }, sp] = await Promise.all([params, searchParams]);
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const [profile, diary] = await Promise.all([loadProfile(username), personalApi.diary(username, page)]);
  if (!profile || !diary) notFound();

  const { user } = profile;
  const own = profile.isMe;
  const pageHref = (p: number) => `/u/${user.username}/diary${p > 1 ? `?page=${p}` : ""}`;

  return (
    <main className="mx-auto max-w-[720px] px-6 pb-16 pt-8">
      <p className="m-0 text-sm text-muted">
        <Link href={`/u/${user.username}`}>@{user.username}</Link>
      </p>
      <h1 className="mb-0 mt-1 text-[28px] font-bold">{own ? "Your diary" : "Diary"}</h1>
      {own && (
        <p className="mb-0 mt-1.5 text-[15px] text-muted">
          Everything you&apos;ve logged, newest first. Edit an entry to fix its date or review, or delete it.
        </p>
      )}

      {diary.entries.length === 0 ? (
        <div className="mt-8 rounded-2xl bg-soft p-8 text-center">
          <p className="m-0 text-[15px] text-muted">
            {page > 1 ? (
              <>
                Nothing more here. <Link href={pageHref(1)}>Back to the newest entries</Link>
              </>
            ) : own ? (
              <>
                Nothing logged yet. <Link href="/log">Log something</Link> and it shows up here.
              </>
            ) : (
              "Nothing logged yet."
            )}
          </p>
        </div>
      ) : (
        <ol className="m-0 mt-6 flex list-none flex-col p-0">
          {diary.entries.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-3 border-b border-line py-3">
              <span className="w-10 flex-none text-center">
                <span className="block text-[11px] font-bold text-muted">{MONTHS[Number(e.loggedOn.slice(5, 7)) - 1]}</span>
                <span className="block text-lg font-bold">{Number(e.loggedOn.slice(8, 10))}</span>
                <span className="block text-[11px] text-muted">{e.loggedOn.slice(0, 4)}</span>
              </span>
              <Link href={`/log/${e.work.slug}`} className="shrink-0">
                <ArtTile work={e.work} badge={null} showTitle={false} rounded="rounded" className="h-12 w-8" sizes="32px" />
              </Link>
              <span className="min-w-0 flex-1">
                <Link href={`/log/${e.work.slug}`} className="block truncate text-sm font-semibold no-underline">
                  {e.work.title}
                </Link>
                <span className="block truncate text-[13px] text-muted">
                  {e.what}
                  {!e.shared && " · Private"}
                </span>
              </span>
              <span className="whitespace-nowrap text-sm">{e.rating != null ? starAverage(e.rating) : "–"}</span>
              {own ? <DiaryEntryEditor entry={e}>{review(e)}</DiaryEntryEditor> : review(e)}
            </li>
          ))}
        </ol>
      )}

      {(page > 1 || diary.nextPage) && diary.entries.length > 0 && (
        <nav aria-label="Diary pages" className="mt-6 flex justify-between gap-3">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="flex h-11 items-center rounded-lg bg-surface inset-ring inset-ring-ink px-5 text-sm font-semibold no-underline hover:bg-soft">
              Newer
            </Link>
          ) : (
            <span />
          )}
          {diary.nextPage && (
            <Link href={pageHref(diary.nextPage)} className="flex h-11 items-center rounded-lg bg-surface inset-ring inset-ring-ink px-5 text-sm font-semibold no-underline hover:bg-soft">
              Older
            </Link>
          )}
        </nav>
      )}
    </main>
  );
}
