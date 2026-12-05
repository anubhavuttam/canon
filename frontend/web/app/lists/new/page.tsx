import type { Metadata } from "next";
import Link from "next/link";
import { ListEditor } from "../../../components/ListEditor";
import { requireMe } from "../../../lib/session";

export const metadata: Metadata = { title: "New list", robots: { index: false } };

export default async function NewListPage() {
  const me = await requireMe("/lists/new");
  return (
    <main className="mx-auto max-w-[720px] px-6 pb-16 pt-8">
      <p className="m-0 text-sm text-muted">
        <Link href={`/u/${me.username}`}>@{me.username}</Link>
      </p>
      <h1 className="mb-8 mt-1 text-[30px] font-bold tracking-[-0.025em]">New list</h1>
      <ListEditor cancelHref={`/u/${me.username}`} />
    </main>
  );
}
