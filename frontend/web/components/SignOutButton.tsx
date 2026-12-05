"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ButtonHTMLAttributes, type ReactNode } from "react";
import { authClient } from "../lib/auth-client";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "onClick" | "disabled" | "children"> & {
  /** Shown before the label, such as the account menu's icon tile. */
  icon?: ReactNode;
};

export function SignOutButton({ icon, className = "", ...rest }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <button
      {...rest}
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
      className={`disabled:opacity-60 ${className}`}
    >
      {icon}
      <span aria-live="polite">{failed ? "Couldn't sign out. Try again" : "Sign out"}</span>
    </button>
  );
}
