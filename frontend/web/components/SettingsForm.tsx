"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MEDIA_COLORS, MEDIA_ICONS, RATING_SCALES, RATING_SCALE_LABELS, scoreOnScale, type MeDto, type RatingScale, type WorkSummary } from "@canon/core";
import { browserApi } from "../lib/browser-api";
import { errorMessage } from "../lib/errors";
import { Select } from "./Select";
import { FIELD, SWITCH } from "./ui";

export function SettingsForm({ me, logged }: { me: MeDto; logged: WorkSummary[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [displayName, setDisplayName] = useState(me.displayName ?? "");
  const [bio, setBio] = useState(me.bio ?? "");
  const [scale, setScale] = useState<RatingScale>(me.ratingScale);
  const [spoilerSafe, setSpoilerSafe] = useState(me.spoilerSafe);
  const [favs, setFavs] = useState<string[]>(() => [0, 1, 2, 3].map((i) => me.favourites[i]?.id ?? ""));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const save = () => {
    if (pending) return;
    setMessage(null);
    startTransition(async () => {
      try {
        await browserApi.updateMe({ displayName: displayName.trim() || null, bio: bio.trim() || null, ratingScale: scale, spoilerSafe });
        await browserApi.setFavourites(favs.filter(Boolean).filter((id, i, all) => all.indexOf(id) === i));
        setMessage({ ok: true, text: "Saved." });
        router.refresh();
      } catch (e) {
        setMessage({ ok: false, text: errorMessage(e, "Couldn't save your settings. Try again.") });
      }
    });
  };

  const input = `w-full rounded-lg px-4 py-3 text-[15px] font-normal ${FIELD}`;
  return (
    <form
      className={`flex flex-col gap-8 ${pending ? "opacity-70" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <section className="flex flex-col gap-4">
        <h2 className="m-0 text-xl font-semibold">Profile</h2>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Display name
          <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={80} className={input} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Bio
          <textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} rows={3} className={`${input} resize-y`} />
          <span className="font-normal text-muted">{bio.length} / 300</span>
        </label>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="m-0 text-xl font-semibold">Favourite four</h2>
        <p className="m-0 text-sm text-muted">Shown on your profile. Pick from what you&apos;ve logged.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {favs.map((id, i) => (
            <Select
              key={i}
              label={`Favourite ${i + 1}`}
              value={id}
              onChange={(v) => setFavs((f) => f.map((x, j) => (j === i ? v : x)))}
              options={[
                { value: "", label: "None" },
                // A work picked in another slot shows, but can't be picked twice.
                ...logged.map((w) => ({ value: w.id, label: w.title, icon: MEDIA_ICONS[w.type], color: MEDIA_COLORS[w.type], disabled: favs.includes(w.id) && id !== w.id })),
              ]}
              className="flex min-w-0 flex-col gap-1.5"
              labelClassName="text-sm font-semibold"
              buttonClassName="flex h-12 w-full items-center justify-between gap-3 rounded-2xl bg-ink/[.05] px-4 text-[15px] hover:bg-ink/[.08] aria-expanded:bg-ink/[.08]"
              listClassName="left-0 right-0 top-[calc(100%+8px)] max-h-80 origin-top overflow-y-auto"
            />
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="m-0 text-xl font-semibold">Rating scale</h2>
        <p className="m-0 text-sm text-muted">Ratings are always saved out of 100; this is how you see and enter them.</p>
        <div role="radiogroup" aria-label="Rating scale" className="flex flex-wrap gap-2">
          {RATING_SCALES.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={scale === s}
              onClick={() => setScale(s)}
              className={`h-11 rounded-full px-[18px] text-sm font-semibold ${scale === s ? "bg-ink text-paper" : "inset-ring inset-ring-line-strong hover:inset-ring-ink"}`}
            >
              {RATING_SCALE_LABELS[s]} <span className="font-normal opacity-80">({scoreOnScale(80, s)})</span>
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="m-0 text-xl font-semibold">Spoilers</h2>
        <label className="flex min-h-11 w-fit items-center gap-3">
          <input type="checkbox" role="switch" checked={spoilerSafe} onChange={(e) => setSpoilerSafe(e.target.checked)} className={SWITCH} />
          <span className="font-semibold">Spoiler-safe mode</span>
        </label>
        <p className="m-0 pl-[52px] text-sm text-muted">Synopses of works after the one you&apos;re on stay hidden until you tap them.</p>
      </section>

      <div className="flex items-center gap-4 border-t border-line pt-6">
        <button type="submit" disabled={pending} className="h-12 rounded-lg bg-accent px-7 text-[15px] font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-60 disabled:hover:bg-accent">
          {pending ? "Saving…" : "Save settings"}
        </button>
        {message && (
          <span role="status" className={message.ok ? "text-sm font-semibold text-success" : "text-sm text-accent-fg"}>
            {message.text}
          </span>
        )}
      </div>
    </form>
  );
}
