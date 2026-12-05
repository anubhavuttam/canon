import type { Metadata } from "next";
import { EditorOrderCard } from "../../components/EditorOrderCard";
import { FlaggedWorkRow } from "../../components/FlaggedWorkRow";
import { personalApi } from "../../lib/api";
import { requireMe } from "../../lib/session";

export const metadata: Metadata = { title: "Editor tools", robots: { index: false } };

export default async function EditorPage() {
  const me = await requireMe("/editor");
  if (me?.role !== "editor" && me?.role !== "admin") {
    return <main className="mx-auto max-w-[1120px] px-6 py-10 text-muted">Editor tools are for Canon editors.</main>;
  }
  const [orders, flagged] = await Promise.all([personalApi.editor.orders(), personalApi.editor.flaggedWorks()]);
  const drafts = orders.filter((o) => o.status === "draft").length;

  return (
    <main className="mx-auto flex max-w-[1120px] flex-col gap-10 px-6 pb-16 pt-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-[30px] font-bold tracking-[-0.025em]">Editor tools</h1>
        <p className="text-muted">
          A chronological order goes live only after an editor approves it. Every change is saved as a revision and can be
          rolled back. Release orders rebuild from release dates by themselves.
        </p>
      </header>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-bold">
          Chronological orders {drafts > 0 && <span className="text-accent-fg">· {drafts} waiting for review</span>}
        </h2>
        {orders.length === 0 && <p className="text-muted">No chronological orders yet.</p>}
        {orders.map((o) => (
          <EditorOrderCard key={`${o.id}-${o.revision}`} order={o} />
        ))}
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-bold">Release dates to check</h2>
        <p className="text-sm text-muted">Works with no release date, or only the month or year.</p>
        {flagged.length === 0 ? (
          <p className="text-muted">Nothing flagged. Every work has a full release date.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-2xl border border-line">
            {flagged.map((f) => (
              <FlaggedWorkRow key={f.work.id} item={f} />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
