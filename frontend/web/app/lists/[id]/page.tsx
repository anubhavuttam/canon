import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MEDIA_LABELS, describeUnits, starAverage } from "@canon/core";
import { ArtTile, Avatar } from "../../../components/ui";
import { loadList } from "../../../lib/loaders";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const list = await loadList(id).catch(() => null);
  return { title: list?.title ?? "List", description: list?.description ?? undefined };
}

export default async function ListPage({ params }: Props) {
  const { id } = await params;
  const list = await loadList(id);
  if (!list) notFound();
  return (
    <main className="mx-auto max-w-[1120px] px-6 pb-16 pt-10">
      <p className="m-0 text-sm font-semibold uppercase tracking-[.4px] text-muted">List</p>
      <h1 className="mb-0 mt-1 text-[30px] font-bold tracking-[-0.025em]">{list.title}</h1>
      <Link href={`/u/${list.owner.username}`} className="mt-3 flex w-fit items-center gap-2.5 no-underline">
        <Avatar user={list.owner} size={32} />
        <span className="text-sm">
          by <b>{list.owner.username}</b> · {list.works.length} works
        </span>
      </Link>
      {list.description && <p className="mt-4 max-w-2xl text-base leading-relaxed">{list.description}</p>}
      <ol className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-x-5 gap-y-7">
        {list.works.map((w, i) => (
          <li key={w.id}>
            <Link href={`/log/${w.slug}`} className="flex flex-col gap-2.5 no-underline">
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
