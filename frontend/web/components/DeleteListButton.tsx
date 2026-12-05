"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { browserApi } from "../lib/browser-api";
import { errorMessage } from "../lib/errors";

/** "Delete list" on your own list: asks first, then goes back to your profile. */
export function DeleteListButton({ listId, title, username }: { listId: string; title: string; username: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function remove() {
    if (pending) return;
    if (!window.confirm(`Delete the list "${title}"? This can't be undone.`)) return;
    setError(null);
    startTransition(async () => {
      try {
        await browserApi.deleteList(listId);
        router.push(`/u/${username}`);
        router.refresh();
      } catch (e) {
        setError(errorMessage(e, "Couldn't delete the list. Try again."));
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={remove}
        disabled={pending}
        className="h-11 whitespace-nowrap rounded-full px-4 text-sm font-semibold text-accent-fg hover:bg-accent-fg/10 disabled:opacity-60"
      >
        {pending ? "Deleting…" : "Delete list"}
      </button>
      {error && (
        <p role="alert" className="m-0 basis-full text-sm text-accent-fg">
          {error}
        </p>
      )}
    </>
  );
}
