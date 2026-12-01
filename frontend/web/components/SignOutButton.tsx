"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { authClient } from "../lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        setFailed(false);
        startTransition(async () => {
          // Only leave once the session is really gone; otherwise the page would still show you signed in.
          const ok = await authClient.signOut().then(
            (r) => !r.error,
            () => false,
          );
          if (!ok) return setFailed(true);
          router.push("/");
          router.refresh();
        });
      }}
      className="border-t border-line px-4 py-2.5 text-left hover:bg-soft disabled:opacity-60"
    >
      {failed ? "Couldn't sign out. Try again" : "Sign out"}
    </button>
  );
}
