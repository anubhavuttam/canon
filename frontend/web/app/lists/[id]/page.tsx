import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MEDIA_LABELS, describeUnits, starAverage } from "@canon/core";
import { DeleteListButton } from "../../../components/DeleteListButton";
import { ArtTile, Avatar } from "../../../components/ui";
import { loadList } from "../../../lib/loaders";
import { getMe } from "../../../lib/session";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const list = await loadList(id).catch(() => null);
  return { title: list?.title ?? "List", description: list?.description ?? undefined };
}

export default async function ListPage({ params }: Props) {
  const { id } = await params;
  const [list, me] = await Promise.all([loadList(id), getMe().catch(() => null)]);
  if (!list) notFound();
  const own = me?.id === list.owner.id;
  return (
    <main className="mx-auto max-w-[1120px] px-6 pb-16 pt-10">
      <p className="m-0 text-xs font-bold text-muted">List</p>
      <h1 className="mb-0 mt-1 text-[30px] font-bold tracking-[-0.025em]">{list.title}</h1>
      <Link href={`/u/${list.owner.username}`} className="mt-3 flex w-fit items-center gap-2.5 no-underline">
        <Avatar user={list.owner} size={32} />
        <span className="text-sm">
          by <b>{list.owner.username}</b> · {list.works.length} works
        </span>
      </Link>
      {list.description && <p className="mt-4 max-w-2xl text-base leading-relaxed">{list.description}</p>}
      {own && (
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Link href={`/lists/${list.id}/edit`} className="flex h-11 items-center rounded-full bg-ink/[.06] px-5 text-sm font-semibold no-underline hover:bg-ink/[.1]">
            Edit list
          </Link>
          <DeleteListButton listId={list.id} title={list.title} username={list.owner.username} />
        </div>
      )}
      {list.works.length === 0 && (
        <div className="mt-8 rounded-2xl bg-soft p-8 text-center">
          <p className="m-0 text-[15px] text-muted">
            {own ? (
              <>
                No works on this list yet. <Link href={`/lists/${list.id}/edit`}>Add some</Link>
              </>
            ) : (
              "No works on this list yet."
            )}
          </p>
        </div>
      )}
      <ol className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-x-5 gap-y-7">
        {list.works.map((w, i) => (
          <li key={w.id}>
            <Link href={`/work/${w.slug}`} className="flex flex-col gap-2.5 no-underline">
              <ArtTile work={w} className="aspect-[2/3]">
                <span className="absolute right-2.5 top-2.5 grid h-7 min-w-7 place-items-center rounded-full bg-surface/90 px-1.5 text-xs font-extrabold text-ink backdrop-blur-sm">{i + 1}</span>
              </ArtTile>
              <span className="flex justify-between gap-2">
                <span className="text-[15px] font-semibold">{w.title}</span>
                <span className="whitespace-nowrap text-sm">{starAverage(w.averageRating)}</span>
              </span>
              <span className="-mt-1.5 text-sm text-muted">
                {[MEDIA_LABELS[w.type], w.releaseYear, describeUnits(w.progressUnit, w.totalUnits)].filter(Boolean).join(" · ")}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </main>
  );
}
