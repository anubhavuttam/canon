"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ORDER_LABELS, type OrderKind } from "@canon/core";
import { browserApi } from "../lib/browser-api";
import { errorMessage } from "../lib/errors";
import { Icon, ICONS, TEXT_LINK } from "./ui";

const linkButton = "flex h-10 items-center gap-2 rounded-lg bg-surface inset-ring inset-ring-ink px-4 text-sm font-semibold hover:bg-soft disabled:opacity-60";

export function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={linkButton}
      onClick={async () => {
        const url = window.location.href.split("?")[0]!;
        try {
          if (navigator.share) await navigator.share({ title, url });
          else {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }
        } catch {
          // share sheet dismissed
        }
      }}
    >
      <Icon d={ICONS.share} size={16} strokeWidth={2} />
      <span aria-live="polite">{copied ? "Link copied" : "Share"}</span>
    </button>
  );
}

/** Heart toggle: following a franchise puts it in Up next. */
export function FollowFranchiseButton({ slug, following, shownOrder }: { slug: string; following: boolean; shownOrder: OrderKind | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [on, setOn] = useState(following);
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={pending}
      className={linkButton}
      onClick={() => {
        const next = !on;
        setOn(next);
        startTransition(async () => {
          try {
            if (next) await browserApi.followFranchise(slug, { preferredOrder: shownOrder });
            else await browserApi.unfollowFranchise(slug);
            router.refresh();
          } catch {
            setOn(!next);
          }
        });
      }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" fill={on ? "currentColor" : "none"} aria-hidden="true" className={on ? "text-accent-fg" : ""}>
        <path d={ICONS.heart} />
      </svg>
      {on ? "Following franchise" : "Follow franchise"}
    </button>
  );
}

/** "Up next follows the chronological order · Use release order instead". */
export function UpNextOrderNote({ slug, upNextOrder, shownOrder }: { slug: string; upNextOrder: OrderKind | null; shownOrder: OrderKind | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (!upNextOrder) return null;
  return (
    <p className={`m-0 text-center text-[13px] text-muted ${pending ? "opacity-60" : ""}`}>
      Up next follows the {ORDER_LABELS[upNextOrder].toLowerCase()}.
      {shownOrder && shownOrder !== upNextOrder && (
        <>
          {" "}
          <button
            type="button"
            disabled={pending}
            className={TEXT_LINK}
            onClick={() => {
              setError(null);
              startTransition(async () => {
                try {
                  await browserApi.followFranchise(slug, { preferredOrder: shownOrder });
                  router.refresh();
                } catch (e) {
                  setError(errorMessage(e, "Couldn't change the order. Try again."));
                }
              });
            }}
          >
            Use the {ORDER_LABELS[shownOrder].toLowerCase()} instead
          </button>
        </>
      )}
      {error && (
        <span role="alert" className="mt-1 block text-accent-fg">
          {error}
        </span>
      )}
    </p>
  );
}
