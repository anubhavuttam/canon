import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Not found", robots: { index: false } };

/** Unknown URLs, and franchises, works, lists or people that don't exist. Same look as the feed's empty state. */
export default function NotFound() {
  return (
    <main className="mx-auto max-w-[1120px] px-6 pb-16 pt-8">
      <div className="mt-6 rounded-2xl border border-dashed border-edge p-8 text-center">
        <h1 className="m-0 text-[17px] font-semibold">We couldn&apos;t find that</h1>
        <p className="mb-0 mt-1.5 text-sm text-muted">
          The link may be wrong, or it was removed. <Link href="/search">Search</Link> or{" "}
          <Link href="/franchises">browse franchises</Link>.
        </p>
      </div>
    </main>
  );
}
