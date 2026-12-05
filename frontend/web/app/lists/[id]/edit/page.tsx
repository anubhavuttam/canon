import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ListEditor } from "../../../../components/ListEditor";
import { loadList } from "../../../../lib/loaders";
import { requireMe } from "../../../../lib/session";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "Edit list", robots: { index: false } };

export default async function EditListPage({ params }: Props) {
  const { id } = await params;
  const me = await requireMe(`/lists/${id}/edit`);
  const list = await loadList(id);
  if (!list) notFound();
  // Someone else's list: show it instead.
  if (list.owner.id !== me.id) redirect(`/lists/${id}`);
  return (
    <main className="mx-auto max-w-[720px] px-6 pb-16 pt-8">
      <p className="m-0 text-sm text-muted">
        <Link href={`/lists/${id}`}>{list.title}</Link>
      </p>
      <h1 className="mb-8 mt-1 text-[30px] font-bold tracking-[-0.025em]">Edit list</h1>
      <ListEditor list={list} cancelHref={`/lists/${id}`} />
    </main>
  );
}
