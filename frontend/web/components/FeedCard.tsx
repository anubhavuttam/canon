"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { MEDIA_LABELS, starAverage, type CommentDto, type FeedItem } from "@canon/core";
import { browserApi } from "../lib/browser-api";
import { errorMessage } from "../lib/errors";
import { ArtTile, Avatar, FIELD, Icon, ICONS, MediaDot, timeAgo } from "./ui";

export function FeedCard({ item, now }: { item: FeedItem; now: string }) {
  const [liked, setLiked] = useState(item.likedByMe);
  const [likes, setLikes] = useState(item.likes);
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<CommentDto[] | null>(null);
  const [count, setCount] = useState(item.comments);
  const [draft, setDraft] = useState("");
  const [showSpoiler, setShowSpoiler] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const canReact = item.kind !== "list";

  const toggleLike = () => {
    const next = !liked;
    setLiked(next);
    setLikes((n) => n + (next ? 1 : -1));
    startTransition(async () => {
      try {
        const r = next ? await browserApi.like(item.id) : await browserApi.unlike(item.id);
        setLikes(r.likes);
      } catch {
        setLiked(!next);
        setLikes((n) => n + (next ? -1 : 1));
      }
    });
  };

  const toggleComments = () => {
    const next = !open;
    setOpen(next);
    if (next && comments === null) {
      setError(null);
      startTransition(async () => {
        try {
          setComments(await browserApi.comments(item.id));
        } catch (e) {
          // Closing and reopening tries again, since comments are still null.
          setError(errorMessage(e, "Couldn't load comments. Close and reopen to try again."));
        }
      });
    }
  };

  const send = () => {
    const body = draft.trim();
    if (!body || pending) return;
    setError(null);
    startTransition(async () => {
      try {
        const c = await browserApi.addComment(item.id, body);
        setComments((cs) => [...(cs ?? []), c]);
        setCount((n) => n + 1);
        setDraft("");
      } catch (e) {
        // The draft stays in the box so nothing typed is lost.
        setError(errorMessage(e, "Couldn't post your comment. Try again."));
      }
    });
  };

  return (
    <article className="border-b border-line py-[26px]">
      <div className="flex gap-3.5">
        <Link href={`/u/${item.user.username}`} aria-label={item.user.username} className="no-underline">
          <Avatar user={item.user} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] leading-[1.45]">
            <Link href={`/u/${item.user.username}`} className="font-bold no-underline">
              {item.user.username}
            </Link>{" "}
            {item.action}{" "}
            <Link href={item.targetHref} className="font-bold no-underline" scroll={false}>
              {item.target}
            </Link>
          </div>
          <div className="mt-1 flex items-center gap-2.5 text-[13px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <MediaDot type={item.medium} />
              {MEDIA_LABELS[item.medium]}
            </span>
            <span aria-hidden="true">·</span>
            {/* Older items show a date ("14 Nov"), which can differ by a day between the server's time zone and yours. */}
            <time dateTime={item.createdAt} suppressHydrationWarning>
              {timeAgo(item.createdAt, new Date(now))}
            </time>
          </div>

          {item.kind === "log" && item.work && (
            <div className="mt-4 flex gap-4 rounded-2xl border border-line p-3.5">
              <Link href={item.targetHref} scroll={false} aria-label={`Open ${item.work.title}`} className="shrink-0">
                <ArtTile work={item.work} badge={null} showTitle={false} rounded="rounded-lg" className="h-24 w-16" sizes="64px" />
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2.5">
                  <Link href={item.targetHref} scroll={false} className="text-[15px] font-semibold no-underline">
                    {item.work.title}
                  </Link>
                  {item.rating != null && <span className="whitespace-nowrap text-sm font-semibold">{starAverage(item.rating)}</span>}
                </div>
                {item.detail && <div className="mt-0.5 text-[13px] text-muted">{item.detail}</div>}
                {item.review &&
                  (item.containsSpoilers && !showSpoiler ? (
                    <button type="button" onClick={() => setShowSpoiler(true)} className="mt-2.5 h-9 rounded-lg bg-surface inset-ring inset-ring-ink px-3.5 text-sm font-semibold hover:bg-soft">
                      Contains spoilers: show review
                    </button>
                  ) : (
                    <p className="mb-0 mt-2.5 text-[15px] leading-[1.55]">{item.review}</p>
                  ))}
              </div>
            </div>
          )}

          {item.kind === "jump" && item.jump && (
            <>
              <div className="mt-4 flex flex-wrap items-stretch gap-2.5">
                {[item.jump.from, item.jump.to].map((side, i) => (
                  <div key={i} className="contents">
                    {i === 1 && (
                      <div aria-hidden="true" className="grid w-7 place-items-center">
                        <Icon d={ICONS.arrow} size={22} strokeWidth={2} />
                      </div>
                    )}
                    <div className="flex-[1_1_180px] rounded-2xl bg-soft px-4 py-3.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <MediaDot type={side.work.type} />
                        {MEDIA_LABELS[side.work.type]}
                      </div>
                      <div className="mt-1 text-[15px] font-semibold">{side.work.title}</div>
                      <div className="mt-0.5 text-[13px] text-muted">{side.note}</div>
                    </div>
                  </div>
                ))}
              </div>
              <Link href={`/franchise/${item.jump.franchiseSlug}#works`} className="mt-3 inline-block text-sm font-semibold">
                See the adaptation map
              </Link>
            </>
          )}

          {item.kind === "list" && item.list && (
            <Link href={item.targetHref} className="mt-4 block rounded-2xl border border-line p-4 no-underline hover:border-line-strong hover:shadow-[var(--elev-card)]">
              <div className="grid max-w-[360px] grid-cols-4 gap-2">
                {item.list.works.map((w) => (
                  <ArtTile key={w.id} work={w} badge={null} titleSize={10} rounded="rounded-lg" className="aspect-[2/3]" sizes="90px" />
                ))}
              </div>
              <div className="mt-3 text-[15px] font-semibold">{item.list.title}</div>
              <div className="mt-0.5 text-[13px] text-muted">
                {item.list.itemCount} works{item.list.description ? ` · ${item.list.description}` : ""}
              </div>
            </Link>
          )}

          {canReact && (
            <div className="-ml-2.5 mt-3 flex items-center gap-1">
              <button
                type="button"
                aria-pressed={liked}
                aria-label={liked ? "Unlike" : "Like"}
                onClick={toggleLike}
                className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm hover:bg-ink/[.06] ${liked ? "text-accent-fg" : "text-muted"}`}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" fill={liked ? "currentColor" : "none"} aria-hidden="true">
                  <path d={ICONS.heart} />
                </svg>
                <span>{likes}</span>
              </button>
              <button
                type="button"
                aria-expanded={open}
                aria-label="Comments"
                onClick={toggleComments}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm text-muted hover:bg-ink/[.06]"
              >
                <Icon d={ICONS.comment} size={18} strokeWidth={2} />
                <span>{count}</span>
              </button>
            </div>
          )}

          {open && (
            <div className={`mt-2 flex flex-col gap-3 rounded-2xl bg-soft p-4 ${pending ? "opacity-70" : ""}`}>
              {comments === null && !error && <p className="m-0 text-sm text-muted">Loading comments</p>}
              {comments?.map((c) => (
                <div key={c.id} className="flex gap-2.5">
                  <Avatar user={c.user} size={28} />
                  <div className="text-sm">
                    <Link href={`/u/${c.user.username}`} className="font-semibold no-underline">
                      {c.user.username}
                    </Link>{" "}
                    {c.body}
                  </div>
                </div>
              ))}
              {comments?.length === 0 && <p className="m-0 text-sm text-muted">No comments yet.</p>}
              {error && (
                <p role="alert" className="m-0 text-sm text-accent-fg">
                  {error}
                </p>
              )}
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  send();
                }}
              >
                <label className="sr-only" htmlFor={`c-${item.id}`}>
                  Add a comment
                </label>
                <input
                  id={`c-${item.id}`}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Add a comment"
                  className={`h-10 min-w-0 flex-1 rounded-lg px-4 text-sm ${FIELD}`}
                />
                <button type="submit" disabled={!draft.trim() || pending} className="h-10 rounded-lg bg-ink px-4 text-sm font-semibold text-paper disabled:opacity-40">
                  Post
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
