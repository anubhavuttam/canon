import type { Metadata } from "next";
import Link from "next/link";
import { MEDIA_PLURALS, MEDIA_TYPES, type MediaType } from "@canon/core";
import { MediumNav } from "../../components/MediumNav";
import { api } from "../../lib/api";

export const metadata: Metadata = { title: "Franchises" };

type Props = { searchParams: Promise<{ medium?: string }> };

export default async function FranchisesPage({ searchParams }: Props) {
  const sp = await searchParams;
  const medium = (MEDIA_TYPES as readonly string[]).includes(sp.medium ?? "") ? (sp.medium as MediaType) : undefined;
  const list = await api.listFranchises(medium).catch(() => null);
  return (
    <>
      <MediumNav label="Filter franchises by medium" active={medium} href={(m) => (m ? `/franchises?medium=${m}` : "/franchises")} />
      <main className="mx-auto max-w-[1120px] px-6 pb-16 pt-8">
        <h1 className="mb-6 mt-0 text-[30px] font-bold tracking-[-0.025em]">
          Franchises{medium ? ` with ${MEDIA_PLURALS[medium].toLowerCase()}` : ""}
        </h1>
        {list === null && <p className="text-muted">Can&apos;t reach the API. Is it running?</p>}
        {list?.length === 0 && <p className="text-muted">No franchises here yet.</p>}
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list?.map((f) => (
            <li key={f.id}>
              <Link href={`/franchise/${f.slug}`} className="block rounded-2xl border border-line bg-surface p-5 no-underline hover:border-line-strong hover:shadow-[var(--elev-card)]">
                <div className="text-lg font-bold">{f.name}</div>
                <div className="text-sm text-muted">{f.workCount} works</div>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
