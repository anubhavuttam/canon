"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { authClient } from "../lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await authClient.signOut();
          router.push("/");
          router.refresh();
        })
      }
      className="border-t border-line px-4 py-2.5 text-left hover:bg-soft disabled:opacity-60"
    >
      Sign out
    </button>
  );
}
