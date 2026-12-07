import Link from "next/link";
import { notFound } from "next/navigation";
import { MEDIA_LABELS, starAverage } from "@canon/core";
import { ArtTile, Avatar } from "../../../../components/ui";
import { personalApi } from "../../../../lib/api";
import { requireMe } from "../../../../lib/session";

type Props = { params: Promise<{ username: string }> };

export const metadata = { title: "Compare taste" };

export default async function ComparePage({ params }: Props) {
  const { username } = await params;
  // Comparing needs your own logs: signed-out visitors sign in and come back, rather than seeing "not found".
  const me = await requireMe(`/u/${encodeURIComponent(username)}/compare`);
  const data = await personalApi.compare(username);
  if (!data) notFound();
  const them = data.them;
  const name = them.displayName ?? them.username;

  return (
    <main className="mx-auto max-w-[1120px] px-6 pb-16 pt-10">
      <div className="flex flex-wrap items-center gap-6">
        <div className="flex -space-x-3">
          <Avatar user={me} size={64} className="ring-4 ring-paper" />
          <Avatar user={them} size={64} className="ring-4 ring-paper" />
        </div>
        <div>
          <h1 className="m-0 text-[30px] font-bold tracking-[-0.025em]">You and {name}</h1>
          <p className="mt-1 text-[15px] text-muted">
            <Link href={`/u/${them.username}`}>@{them.username}</Link> · {data.inCommon} works in common
          </p>
        </div>
        <div className="ml-auto rounded-2xl bg-surface p-6 text-center shadow-[var(--elev-card)] dark:ring-1 dark:ring-line">
          <div className="text-[44px] font-extrabold leading-none tracking-[-1px]">{data.agreement != null ? `${data.agreement}%` : "–"}</div>
          <div className="mt-1 text-[13px] font-semibold text-muted">rating agreement</div>
        </div>
      </div>

      <section className="mt-10 border-t border-line pt-9">
        <h2 className="mb-4 mt-0 text-xl font-bold">Logged by both of you</h2>
        {data.both.length === 0 ? (
          <p className="text-muted">Nothing in common yet.</p>
        ) : (
          <ul className="flex flex-col">
            {data.both.map((b) => (
              <li key={b.work.id} className="flex items-center gap-4 border-b border-line py-2.5">
                <ArtTile work={b.work} badge={null} showTitle={false} rounded="rounded" className="h-12 w-8 shrink-0" sizes="32px" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{b.work.title}</div>
                  <div className="text-[13px] text-muted">{MEDIA_LABELS[b.work.type]}</div>
                </div>
                <div className="w-24 text-right text-sm">
                  <div className="text-xs font-bold text-muted">You</div>
                  {b.mine != null ? starAverage(b.mine) : "–"}
                </div>
                <div className="w-24 text-right text-sm">
                  <div className="text-xs font-bold text-muted">{name}</div>
                  {b.theirs != null ? starAverage(b.theirs) : "–"}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {data.onlyThem.length > 0 && (
        <section className="mt-10 border-t border-line pt-9">
          <h2 className="mb-1 mt-0 text-xl font-bold">{name} loved these. You haven&apos;t tried them</h2>
          <p className="mb-5 mt-0 text-sm text-muted">Rated 4 stars or more.</p>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-5 gap-y-6">
            {data.onlyThem.map((w) => (
              <li key={w.id}>
                <Link href={`/work/${w.slug}`} className="flex flex-col gap-2 no-underline">
                  <ArtTile work={w} className="aspect-[2/3]" titleSize={14} sizes="(max-width: 640px) 33vw, 160px" />
                  <span className="text-sm font-semibold">{w.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
