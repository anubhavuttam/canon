"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { MeDto } from "@canon/core";
import { browserApi } from "../lib/browser-api";
import { errorMessage } from "../lib/errors";
import { FIELD } from "./ui";

/**
 * Settings → Delete account. Accounts with a password confirm with it; Google-only accounts type
 * their username instead (the API then asks for a sign-in from the last day).
 */
export function DeleteAccount({ me }: { me: Pick<MeDto, "username" | "hasPassword"> }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);

  const ready = me.hasPassword ? password.length > 0 : typed.trim().toLowerCase() === me.username;

  const submit = () => {
    if (pending || !ready) return;
    setError(null);
    startTransition(async () => {
      try {
        await browserApi.deleteAccount(me.hasPassword ? { password } : {});
        // The API has signed this browser out; the home page now shows the signed-out view.
        router.replace("/");
        router.refresh();
      } catch (e) {
        setError(errorMessage(e, "Couldn't delete your account. Try again."));
      }
    });
  };

  const cancel = () => {
    setOpen(false);
    setPassword("");
    setTyped("");
    setError(null);
  };

  const input = `w-full rounded-lg px-4 py-3 text-[15px] font-normal ${FIELD}`;
  return (
    <section aria-labelledby="h-delete" className="mt-12 flex flex-col gap-3 border-t border-line pt-8">
      <h2 id="h-delete" className="m-0 text-xl font-semibold">
        Delete account
      </h2>
      <p className="m-0 text-sm text-muted">
        Deletes your account and everything you&apos;ve logged: entries, ratings, reviews, lists, favourites, likes, comments and follows. This
        can&apos;t be undone.
      </p>

      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="h-11 w-fit rounded-lg bg-surface inset-ring inset-ring-ink px-[18px] text-sm font-semibold hover:bg-soft">
          Delete account…
        </button>
      ) : (
        <form
          className={`flex flex-col gap-4 ${pending ? "opacity-70" : ""}`}
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {me.hasPassword ? (
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Your password
              <input
                type="password"
                autoComplete="current-password"
                required
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={input}
              />
            </label>
          ) : (
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Type your username, {me.username}, to confirm
              <input autoComplete="off" required autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} className={input} />
            </label>
          )}

          {error && (
            <p role="alert" className="m-0 rounded-2xl bg-accent-fg/10 px-4 py-3 text-sm text-accent-fg">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={pending || !ready}
              className="h-12 rounded-lg bg-accent px-7 text-[15px] font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-60 disabled:hover:bg-accent"
            >
              {pending ? "Deleting…" : "Delete my account"}
            </button>
            <button type="button" onClick={cancel} disabled={pending} className="h-12 rounded-lg bg-surface inset-ring inset-ring-ink px-7 text-[15px] font-semibold hover:bg-soft">
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
