"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { browserApi } from "../lib/browser-api";

export function FollowUserButton({
  username,
  following,
  size = "sm",
  variant = "outline",
}: {
  username: string;
  following: boolean;
  size?: "sm" | "lg";
  variant?: "outline" | "accent";
}) {
  const router = useRouter();
  const [on, setOn] = useState(following);
  const [pending, startTransition] = useTransition();
  const big = size === "lg";
  const cls = on
    ? "border border-ink bg-ink text-white"
    : variant === "accent"
      ? "border-0 bg-accent text-white"
      : "border border-ink bg-white text-ink";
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
      className={`${big ? "h-12 flex-1 rounded-[10px] text-[15px] font-semibold" : "h-10 rounded-full px-3.5 text-[13px] font-bold"} ${cls}`}
    >
      {on ? "Following" : "Follow"}
    </button>
  );
}
