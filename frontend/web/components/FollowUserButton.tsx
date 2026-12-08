"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { browserApi } from "../lib/browser-api";

export function FollowUserButton({
  username,
  following,
  size = "sm",
  variant = "soft",
}: {
  username: string;
  following: boolean;
  size?: "sm" | "lg";
  variant?: "soft" | "accent";
}) {
  const router = useRouter();
  const [on, setOn] = useState(following);
  const [pending, startTransition] = useTransition();
  const big = size === "lg";
  const cls = on
    ? "bg-ink text-paper"
    : variant === "accent"
      ? "bg-accent text-on-accent hover:bg-accent-hover"
      : "bg-surface text-ink inset-ring inset-ring-ink hover:bg-soft";
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={pending}
      onClick={() => {
        const next = !on;
        setOn(next);
        startTransition(async () => {
          try {
            if (next) await browserApi.followUser(username);
            else await browserApi.unfollowUser(username);
            router.refresh();
          } catch {
            setOn(!next);
          }
        });
      }}
      className={`${big ? "h-12 flex-1 rounded-lg text-[15px] font-semibold" : "h-10 rounded-lg px-3.5 text-[13px] font-bold"} ${cls}`}
    >
      {on ? "Following" : "Follow"}
    </button>
  );
}
