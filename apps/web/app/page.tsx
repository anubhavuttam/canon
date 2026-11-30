import Link from "next/link";
import { api } from "../lib/api";

export default async function HomePage() {
  const list = await api.listFranchises().catch(() => null);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold tracking-tight">Franchises</h1>
      {list === null && (
        <p className="text-muted">Can&apos;t reach the API. Is it running? Try <code>pnpm dev</code> from the repo root.</p>
      )}
      {list?.length === 0 && (
        <p className="text-muted">
          No franchises yet. Run <code>pnpm db:seed</code> or <code>pnpm sync:anilist &quot;Frieren&quot;</code>.
        </p>
      )}
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list?.map((f) => (
          <li key={f.id}>
            <Link
              href={`/franchise/${f.slug}`}
              className="block rounded-xl border border-line p-5 shadow-sm transition hover:shadow-md"
            >
              <div className="text-lg font-bold">{f.name}</div>
              <div className="text-muted">{f.workCount} works</div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
