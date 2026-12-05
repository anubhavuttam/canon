"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MEDIA_LABELS, RATING_SCALES, RATING_SCALE_LABELS, scoreOnScale, type MeDto, type RatingScale, type WorkSummary } from "@canon/core";
import { browserApi } from "../lib/browser-api";
import { errorMessage } from "../lib/errors";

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

  const input = "w-full rounded-xl border border-edge bg-paper px-3.5 py-3 text-[15px] font-normal outline-none hover:border-muted focus:border-ink focus:ring-1 focus:ring-ink";
  return (
    <form
      className={`flex flex-col gap-8 ${pending ? "opacity-70" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <section className="flex flex-col gap-4">
        <h2 className="m-0 text-xl font-bold">Profile</h2>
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
        <h2 className="m-0 text-xl font-bold">Favourite four</h2>
        <p className="m-0 text-sm text-muted">Shown on your profile. Pick from what you&apos;ve logged.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {favs.map((id, i) => (
            <label key={i} className="flex flex-col gap-1.5 text-sm font-semibold">
              Favourite {i + 1}
              <select
                value={id}
                onChange={(e) => setFavs((f) => f.map((x, j) => (j === i ? e.target.value : x)))}
                className={`${input} bg-paper`}
              >
                <option value="">None</option>
                {logged.map((w) => (
                  <option key={w.id} value={w.id} disabled={favs.includes(w.id) && id !== w.id}>
                    {w.title} ({MEDIA_LABELS[w.type]})
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="m-0 text-xl font-bold">Rating scale</h2>
        <p className="m-0 text-sm text-muted">Ratings are always saved out of 100; this is how you see and enter them.</p>
        <div role="radiogroup" aria-label="Rating scale" className="flex flex-wrap gap-2">
          {RATING_SCALES.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={scale === s}
              onClick={() => setScale(s)}
              className={`h-11 rounded-full border px-[18px] text-sm font-semibold ${scale === s ? "border-ink bg-ink text-paper" : "border-line-strong hover:border-ink"}`}
            >
              {RATING_SCALE_LABELS[s]} <span className="font-normal opacity-80">({scoreOnScale(80, s)})</span>
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="m-0 text-xl font-bold">Spoilers</h2>
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" checked={spoilerSafe} onChange={(e) => setSpoilerSafe(e.target.checked)} className="h-5 w-5 accent-accent" />
          <span className="font-semibold">Spoiler-safe mode</span>
        </label>
        <p className="m-0 pl-8 text-sm text-muted">Synopses of works after the one you&apos;re on stay hidden until you tap them.</p>
      </section>

      <div className="flex items-center gap-4 border-t border-line pt-6">
        <button type="submit" disabled={pending} className="h-12 rounded-[10px] bg-accent px-[26px] text-base font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-60 disabled:hover:bg-accent">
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
