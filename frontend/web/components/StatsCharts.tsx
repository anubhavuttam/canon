"use client";

import { useState } from "react";
import { MEDIA_COLORS, MEDIA_PLURALS, type StatsDto } from "@canon/core";

/** "Where your time went": one bar split by medium, with a legend. Hover a medium for its share. */
export function TimeSplit({ stats }: { stats: StatsDto }) {
  const [hover, setHover] = useState<string | null>(null);
  const total = stats.totalHours || 1;
  const hm = stats.mediums.find((m) => m.type === hover);
  return (
    <section aria-labelledby="h-time">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="h-time" className="m-0 text-xl font-bold">
          Where your time went
        </h2>
        <span className="text-[13px] text-muted" aria-live="polite">
          {hm ? `${MEDIA_PLURALS[hm.type]}: ${hm.hours} h · ${Math.round((hm.hours / total) * 100)}% of your time` : "Hover a medium for its share"}
        </span>
      </div>
      <div className="mb-4 mt-3.5 flex items-baseline gap-2.5">
        <span className="text-[44px] font-extrabold tabular-nums tracking-[-0.03em]">{stats.totalHours.toLocaleString("en-US")}</span>
        <span className="text-[15px] text-muted">
          hours across {stats.mediums.length} {stats.mediums.length === 1 ? "medium" : "mediums"}
        </span>
      </div>
      {stats.mediums.length > 0 ? (
        <>
          <div role="img" aria-label={`Hours by medium: ${stats.mediums.map((m) => `${MEDIA_PLURALS[m.type]} ${m.hours}`).join(", ")}`} className="flex h-7 gap-0.5">
            {stats.mediums.map((m, i) => (
              <span
                key={m.type}
                title={`${MEDIA_PLURALS[m.type]}: ${m.hours} h`}
                onMouseEnter={() => setHover(m.type)}
                onMouseLeave={() => setHover(null)}
                className="min-w-1 transition-opacity"
                style={{
                  flex: `${Math.max(m.hours, 0.5)} 1 0`,
                  background: MEDIA_COLORS[m.type],
                  opacity: hover && hover !== m.type ? 0.3 : 1,
                  borderRadius: i === 0 && i === stats.mediums.length - 1 ? 6 : i === 0 ? "6px 0 0 6px" : i === stats.mediums.length - 1 ? "0 6px 6px 0" : 0,
                }}
              />
            ))}
          </div>
          <div className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-6 gap-y-[18px]">
            {stats.mediums.map((m) => (
              <div key={m.type} onMouseEnter={() => setHover(m.type)} onMouseLeave={() => setHover(null)} className="flex flex-col gap-0.5">
                <span className="flex items-center gap-2 text-[13px] font-semibold">
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[3px]" style={{ background: MEDIA_COLORS[m.type] }} />
                  {MEDIA_PLURALS[m.type]}
                </span>
                <span className="text-[22px] font-extrabold tabular-nums">{m.count.toLocaleString("en-US")}</span>
                <span className="text-[13px] text-muted">
                  {m.unitLabel} · {m.hours} h
                </span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="text-muted">Nothing logged in this period yet.</p>
      )}
    </section>
  );
}

/** Logs per month (or per year), with hover detail. */
export function ActivityChart({ stats }: { stats: StatsDto }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...stats.activity.map((a) => a.count));
  const peak = stats.activity.reduce((b, a) => (a.count > b.count ? a : b), stats.activity[0]!);
  const shown = hover != null ? stats.activity[hover]! : null;
  const year = stats.range === "year";
  return (
    <section aria-labelledby="h-act" className="border-t border-line pt-9">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="h-act" className="m-0 text-xl font-bold">
          {year ? "Logs per month" : "Logs per year"}
        </h2>
        <span aria-live="polite" className="text-sm font-semibold">
          {shown ? `${shown.name}: ${shown.future ? "not yet" : `${shown.count} logs`}` : peak.count ? `Busiest: ${peak.name} · ${peak.count} logs` : "No logs yet"}
        </span>
      </div>
      <div className="mt-5 flex h-40 items-end gap-1.5 border-b border-line-strong">
        {stats.activity.map((a, i) => (
          <button
            key={a.name}
            type="button"
            aria-label={`${a.name}: ${a.future ? "not yet" : `${a.count} logs`}`}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            onBlur={() => setHover(null)}
            className="flex h-full flex-1 cursor-default items-end border-0 bg-transparent p-0"
          >
            <span
              className="mx-auto block w-full rounded-t"
              style={{
                maxWidth: year ? 40 : 72,
                height: a.future ? 0 : `${Math.max(a.count ? 2 : 0, (a.count / max) * 100)}%`,
                background: hover === i ? "var(--color-ink)" : "var(--color-chart)",
              }}
            />
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5">
        {stats.activity.map((a) => (
          <span key={a.name} className="flex-1 text-center text-xs text-muted">
            {a.label}
          </span>
        ))}
      </div>
    </section>
  );
}
