import { MEDIA_COLORS, MEDIA_ICONS, MEDIA_LABELS, coverColor, type MediaType, type UserSummary, type WorkSummary } from "@canon/core";
import Image from "next/image";
import type { ReactNode } from "react";
import { isOptimizedCover } from "../lib/cover-hosts";

/** The canon wordmark: the name alone, brand red in light and white in dark. `color` pins it (the year card has its own theme). */
export function Wordmark({ className = "", color }: { className?: string; color?: string }) {
  return (
    <span className={`font-extrabold leading-none tracking-[-0.045em] text-accent-fg dark:text-strong ${className}`} style={color ? { color } : undefined}>
      canon
    </span>
  );
}

/** 24×24 stroke icon from a path. */
export function Icon({ d, size = 24, strokeWidth = 1.8, className }: { d: string; size?: number; strokeWidth?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={d} />
    </svg>
  );
}

export const ICONS = {
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5",
  menu: "M4 7h16M4 12h16M4 17h16",
  share: "M12 3v12M7 8l5-5 5 5M5 14v6h14v-6",
  heart: "M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9z",
  comment: "M4 5h16v11H9l-5 4z",
  close: "M5 5l14 14M19 5L5 19",
  chevron: "M9 5l7 7-7 7",
  arrow: "M5 12h14M13 6l6 6-6 6",
  calendar: "M3 5h18v16H3zM3 10h18M8 3v4M16 3v4",
  repeat: "M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5",
  check: "M5 12l5 5 9-10",
  grid: "M5 5h.01M12 5h.01M19 5h.01M5 12h.01M12 12h.01M19 12h.01M5 19h.01M12 19h.01M19 19h.01",
  "two-ways": "M4 6h7v12H4zM13 6h7v12h-7z",
  half: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18",
  prequel: "M5 4h11l3 3v13H5zM9 10h6M9 14h6",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8h.01M11 12h1v5h1",
  timeline: "M4 6h16M4 12h10M4 18h13",
  moon: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  home: "M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5",
  user: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20a7.5 7.5 0 0 1 15 0",
  users: "M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 20a6.5 6.5 0 0 1 13 0M15.5 5.3a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8",
  sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5",
  pencil: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  "sign-out": "M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10",
  minus: "M5 12h14",
  plus: "M12 5v14M5 12h14",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
} as const;

/**
 * A soft, filled field (input, textarea) that lifts into a raised surface while you type in it.
 * Add the shape: rounded-2xl for fields in a form, rounded-full for one-line inputs beside a button.
 */
export const FIELD =
  "border border-transparent bg-ink/[.05] outline-none placeholder:text-muted hover:bg-ink/[.08] focus:border-edge focus:bg-surface focus:shadow-[var(--elev-pill)]";
/** The same for a box that wraps an input with other content, such as an icon and a label. */
export const FIELD_WRAP =
  "border border-transparent bg-ink/[.05] hover:bg-ink/[.08] has-[input:focus]:border-edge has-[input:focus]:bg-surface has-[input:focus]:shadow-[var(--elev-pill)]";
/** A button that reads as a link inside a sentence ("Try again", "Use the release order instead"). */
export const TEXT_LINK = "font-semibold text-ink underline decoration-current/35 underline-offset-[3px] hover:decoration-current";
/** A checkbox drawn as an on/off switch. Give the input role="switch". */
export const SWITCH =
  "relative h-6 w-10 shrink-0 appearance-none rounded-full bg-ink/[.15] checked:bg-ink before:absolute before:left-0.5 before:top-0.5 before:h-5 before:w-5 before:rounded-full before:bg-white before:shadow-[0_1px_2px_rgb(0_0_0/.3)] before:transition-transform before:duration-200 before:ease-out checked:before:translate-x-4 checked:before:bg-paper";

export function MediumIcon({ type, size = 24 }: { type: MediaType | "all"; size?: number }) {
  return <Icon d={MEDIA_ICONS[type]} size={size} />;
}

export function Avatar({ user, size = 44, className = "" }: { user: Pick<UserSummary, "username" | "displayName" | "avatarColor">; size?: number; className?: string }) {
  const initial = (user.displayName ?? user.username).charAt(0).toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={`inline-grid shrink-0 place-items-center rounded-full font-bold text-white ${className}`}
      style={{ width: size, height: size, background: user.avatarColor, fontSize: Math.round(size * 0.38) }}
    >
      {initial}
    </span>
  );
}

export function MediaDot({ type, size = 8 }: { type: MediaType; size?: number }) {
  return <span aria-hidden="true" className="inline-block shrink-0 rounded-[2px]" style={{ width: size, height: size, background: MEDIA_COLORS[type] }} />;
}

/** Placeholder poster: a muted colour per work and a city skyline, until licensed artwork is loaded. */
export function ArtTile({
  work,
  badge,
  showTitle = true,
  titleSize = 17,
  className = "",
  rounded = "rounded-xl",
  sizes = "(max-width: 640px) 50vw, 240px",
  priority = false,
  children,
}: {
  work: Pick<WorkSummary, "slug" | "title" | "type" | "coverUrl">;
  badge?: string | null;
  showTitle?: boolean;
  titleSize?: number;
  className?: string;
  rounded?: string;
  /** How wide the tile is shown, so the optimizer sends a cover no bigger than that. Default: a grid poster. */
  sizes?: string;
  /** Load the cover straight away instead of when it nears the screen: only for the main cover at the top of a page. */
  priority?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className={`relative overflow-hidden ${rounded} ${className} after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_0_0_0_1px_rgb(0_0_0/0.06)] dark:after:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.06)]`}
      style={{ background: coverColor(work.slug) }}
    >
      {work.coverUrl ? (
        <Image
          src={work.coverUrl}
          alt=""
          fill
          sizes={sizes}
          priority={priority}
          unoptimized={!isOptimizedCover(work.coverUrl)}
          className="object-cover"
        />
      ) : (
        <svg viewBox="0 0 120 180" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <path d="M0 180v-50h16v-26h14v30h12V90h18v44h14v-24h16v-36h16v106z" fill="rgba(0,0,0,.32)" />
        </svg>
      )}
      {badge !== null && (
        <span className="absolute left-2.5 top-2.5 rounded-full bg-surface/90 px-2 py-1 text-[11px] font-bold text-ink backdrop-blur-sm">{badge ?? MEDIA_LABELS[work.type]}</span>
      )}
      {showTitle && !work.coverUrl && (
        <span className="absolute inset-x-3 bottom-3 font-extrabold leading-[1.15] text-white" style={{ fontSize: titleSize }}>
          {work.title}
        </span>
      )}
      {children}
    </div>
  );
}

/** Pill chip with a medium dot: "● Games". */
export function MediumChip({ type, label }: { type: MediaType; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-ink/[.06] px-2.5 py-1 text-xs font-semibold">
      <MediaDot type={type} />
      {label}
    </span>
  );
}

/** Relative time: "2 h ago", "Yesterday", "3 days ago", "14 Nov". */
export function timeAgo(iso: string, now = new Date()): string {
  const then = new Date(iso);
  const mins = Math.round((now.getTime() - then.getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return then.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(then.getFullYear() !== now.getFullYear() && { year: "numeric" }) });
}
