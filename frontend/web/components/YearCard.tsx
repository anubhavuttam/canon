"use client";

import { useState } from "react";
import { MEDIA_PLURALS, type MediaType, type YearInReviewDto } from "@canon/core";
import { ArtTile, Wordmark } from "./ui";

const LIGHT: Record<MediaType, string> = {
  anime: "#2a78d6",
  manga: "#eb6834",
  light_novel: "#0f7b74",
  game: "#1baf7a",
  show: "#eda100",
  movie: "#e87ba4",
  book: "#008300",
  comic: "#6250d6",
};
const DARK: Record<MediaType, string> = {
  anime: "#3987e5",
  manga: "#d95926",
  light_novel: "#2a9d94",
  game: "#199e70",
  show: "#c98500",
  movie: "#d55181",
  book: "#0ca30c",
  comic: "#9085e9",
};

/** The shareable 9:16 story card, drawn at half scale (540 × 960). */
export function YearCard({ data }: { data: YearInReviewDto }) {
  const [dark, setDark] = useState(true);
  const [copied, setCopied] = useState(false);
  const c = dark
    ? { bg: "#141414", fg: "#f5f5f5", muted: "#b8b8b8", line: "#333333", panel: "#222222", colors: DARK, accent2: "#ffffff" }
    : { bg: "#fcfcfb", fg: "#1a1a1a", muted: "#5e5e5e", line: "#e2e2e2", panel: "#f2f2f0", colors: LIGHT, accent2: "#c1273f" };
  const name = data.user.displayName ?? data.user.username;
  const total = data.mediums.reduce((s, m) => s + m.hours, 0) || 1;

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <div role="group" aria-label="Theme" className="flex rounded-full border border-line-strong p-1">
          {(["Dark", "Light"] as const).map((t) => {
            const on = (t === "Dark") === dark;
            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                onClick={() => setDark(t === "Dark")}
                className={`h-10 rounded-full px-[18px] text-sm font-semibold ${on ? "bg-ink text-paper" : ""}`}
              >
                {t}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(window.location.href);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          className="h-12 rounded-full bg-ink/[.06] px-6 text-[15px] font-semibold hover:bg-ink/[.1]"
        >
          <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
        </button>
      </div>

      <article
        aria-label={`${name}'s ${data.year} in stories`}
        className="flex w-[540px] max-w-full flex-col overflow-hidden rounded-[18px] px-[42px] pb-10 pt-11 shadow-[0_12px_40px_rgba(0,0,0,.25)] dark:ring-1 dark:ring-line"
        style={{ background: c.bg, color: c.fg, minHeight: 960 }}
      >
        <div className="flex items-center justify-between">
          {/* The card has its own light/dark switch, so the wordmark follows that, not the site theme. */}
          <Wordmark className="text-[24px]" color={dark ? "#ffffff" : "#c1273f"} />
          <span className="text-[15px] font-semibold" style={{ color: c.muted }}>
            @{data.user.username}
          </span>
        </div>

        <div className="mt-12">
          <div className="text-[19px] font-bold" style={{ color: c.muted }}>
            {name}&apos;s {data.year} in stories
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-[110px] font-extrabold leading-[.9] tracking-[-5px]">{data.totalHours}</span>
            <span className="text-[28px] font-bold leading-[1.05]">
              hours
              <br />
              of stories
            </span>
          </div>
          <div className="mt-3 text-[19px]" style={{ color: c.muted }}>
            {data.worksLogged} works across {data.mediums.length} {data.mediums.length === 1 ? "medium" : "mediums"}
          </div>
        </div>

        {data.mediums.length > 0 && (
          <div className="mt-8">
            <div role="img" aria-label={`Hours by medium: ${data.mediums.map((m) => `${MEDIA_PLURALS[m.type]} ${m.hours}`).join(", ")}`} className="flex h-8 gap-0.5">
              {data.mediums.map((m, i) => (
                <span
                  key={m.type}
                  style={{
                    flex: `${Math.max(m.hours / total, 0.02)} 1 0`,
                    background: c.colors[m.type],
                    borderRadius: data.mediums.length === 1 ? 6 : i === 0 ? "6px 0 0 6px" : i === data.mediums.length - 1 ? "0 6px 6px 0" : 0,
                  }}
                />
              ))}
            </div>
            <div className="mt-4 grid grid-cols-4 gap-x-2.5 gap-y-3">
              {data.mediums.map((m) => (
                <div key={m.type} className="flex flex-col gap-0.5">
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                    <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[3px]" style={{ background: c.colors[m.type] }} />
                    {MEDIA_PLURALS[m.type]}
                  </span>
                  <span className="text-[17px] font-extrabold">{m.hours} h</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {data.topFranchise && (
          <div className="mt-8 flex items-center gap-[18px] rounded-[14px] p-[17px]" style={{ background: c.panel }}>
            {data.topFranchise.cover && (
              <ArtTile work={data.topFranchise.cover} badge={null} showTitle={false} rounded="rounded-[9px]" className="h-[135px] w-[90px] shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-bold uppercase tracking-[1px]" style={{ color: c.muted }}>
                Top franchise
              </div>
              <div className="mt-1 text-[29px] font-extrabold leading-[1.05]">{data.topFranchise.name}</div>
              <div className="mt-1.5 text-base">{data.topFranchise.summary}</div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {data.topFranchise.chips.map((chip) => (
                  <span key={chip.label} className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold" style={{ borderColor: c.line }}>
                    <span aria-hidden="true" className="h-[7px] w-[7px] rounded-[2px]" style={{ background: c.colors[chip.type] }} />
                    {chip.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="mt-3.5 grid grid-cols-3 gap-2.5">
          {[
            ["Most read", data.mostRead],
            ["Longest play", data.longestPlay],
            ["Top rated", data.topRated],
          ].map(([label, v]) => {
            const value = v as YearInReviewDto["mostRead"];
            return (
              <div key={label as string} className="rounded-[14px] p-[17px]" style={{ background: c.panel }}>
                <div className="text-xs font-bold" style={{ color: c.muted }}>
                  {label as string}
                </div>
                <div className="mt-1 line-clamp-2 text-lg font-extrabold leading-[1.1]">{value?.title ?? "–"}</div>
                <div className="mt-1 text-[13px]" style={{ color: c.muted }}>
                  {value?.detail ?? "Nothing yet"}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-7 border-t-2 pt-5" style={{ borderColor: c.line }}>
          <div className="text-[13px] font-bold uppercase tracking-[1px]" style={{ color: c.muted }}>
            Your taste type
          </div>
          <div className="mt-1.5 text-4xl font-extrabold leading-[1.05]" style={{ color: c.accent2 }}>
            {data.taste.name}
          </div>
          <div className="mt-2 text-base leading-[1.4]">{data.taste.text}</div>
        </div>

        <div className="mt-auto flex items-center justify-between pt-8 text-sm" style={{ color: c.muted }}>
          <span>Your whole year in stories</span>
          <span className="font-bold" style={{ color: c.fg }}>
            canon · @{data.user.username}
          </span>
        </div>
      </article>
    </div>
  );
}
