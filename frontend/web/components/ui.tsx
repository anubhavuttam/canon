import { MEDIA_COLORS, MEDIA_ICONS, MEDIA_LABELS, coverColor, type MediaType, type UserSummary, type WorkSummary } from "@canon/core";
import type { ReactNode } from "react";

/** The canon mark: a ring and a dot. */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="14" fill="none" stroke="currentColor" strokeWidth="3" />
      <circle cx="16" cy="16" r="6" fill="currentColor" />
    </svg>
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
} as const;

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
  children,
}: {
  work: Pick<WorkSummary, "slug" | "title" | "type" | "coverUrl">;
  badge?: string | null;
  showTitle?: boolean;
  titleSize?: number;
  className?: string;
  rounded?: string;
  children?: ReactNode;
}) {
  return (
    <div className={`relative overflow-hidden ${rounded} ${className}`} style={{ background: coverColor(work.slug) }}>
      {work.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={work.coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <svg viewBox="0 0 120 180" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <path d="M0 180v-50h16v-26h14v30h12V90h18v44h14v-24h16v-36h16v106z" fill="rgba(0,0,0,.32)" />
        </svg>
      )}
      {badge !== null && (
        <span className="absolute left-2.5 top-2.5 rounded-full bg-white/90 px-2 py-1 text-[11px] font-bold text-ink">{badge ?? MEDIA_LABELS[work.type]}</span>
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
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line-strong px-2.5 py-1 text-xs font-semibold">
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
