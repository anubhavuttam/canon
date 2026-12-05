"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { TEXT_LINK } from "../components/ui";

/**
 * Shown in place of a page that failed to load (usually the API being down or erroring), inside
 * the normal header and footer. Same look as the feed's empty state.
 */
export default function PageError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <main className="mx-auto max-w-[1120px] px-6 pb-16 pt-8">
      <div role="alert" className="mt-6 rounded-2xl bg-soft p-8 text-center">
        <h1 className="m-0 text-[17px] font-semibold">This page didn&apos;t load</h1>
        <p className="mb-0 mt-1.5 text-sm text-muted">
          Something went wrong on our side, or canon can&apos;t be reached right now.{" "}
          <button
            type="button"
            disabled={pending}
            // The failure was on the server, so fetch the page again (refresh) before re-rendering it (reset).
            onClick={() =>
              startTransition(() => {
                router.refresh();
                reset();
              })
            }
            className={`${TEXT_LINK} disabled:opacity-60`}
          >
            {pending ? "Trying again…" : "Try again"}
          </button>{" "}
          or <Link href="/">go home</Link>.
        </p>
      </div>
    </main>
  );
}
