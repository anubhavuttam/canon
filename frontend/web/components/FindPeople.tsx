"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import type { UserSummary } from "@canon/core";
import { browserApi } from "../lib/browser-api";
import { errorMessage } from "../lib/errors";
import { FollowUserButton } from "./FollowUserButton";
import { Avatar } from "./ui";

type Person = UserSummary & { followedByMe: boolean };

/** Wait this long after the last keystroke before searching, so typing a name sends one request. */
const DEBOUNCE_MS = 300;
const MAX_QUERY = 64;
const MAX_RESULTS = 8;

/** "Find people" in the home sidebar: opens a small search box in place and lists matches as you type. */
export function FindPeople({ meId }: { meId: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [results, setResults] = useState<{ q: string; people: Person[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Only the newest search may update the list, so a slow early reply can't replace a later one.
  const latest = useRef(0);
  const toggle = useRef<HTMLButtonElement>(null);
  const inputId = useId();
  const panelId = useId();

  const search = async (raw: string) => {
    if (timer.current) clearTimeout(timer.current);
    const q = raw.trim().replace(/^@+/, "").trim();
    const id = ++latest.current;
    setError(null);
    if (!q) {
      setResults(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const people = await browserApi.people(q, MAX_RESULTS);
      if (id === latest.current) setResults({ q, people });
    } catch (e) {
      if (id === latest.current) setError(errorMessage(e, "Couldn't search right now. Try again."));
    } finally {
      if (id === latest.current) setLoading(false);
    }
  };

  const change = (value: string) => {
    setDraft(value);
    if (timer.current) clearTimeout(timer.current);
    // The spinner shows from the keystroke until the results land, and a reply to an older
    // query is dropped, so it can't switch the spinner off while the next search is waiting.
    latest.current++;
    setLoading(value.replace(/^\s*@*/, "").trim().length > 0);
    timer.current = setTimeout(() => void search(value), DEBOUNCE_MS);
  };

  return (
    <div className="mt-3">
      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="cursor-pointer text-sm font-semibold hover:text-strong"
      >
        Find people
      </button>

      {/* What was typed and found stays in state, so it's all still there when the panel reopens. */}
      {open && (
        <div id={panelId} className="mt-3">
          <form
            role="search"
            className="relative"
            onSubmit={(e) => {
              e.preventDefault();
              void search(draft);
            }}
          >
            <label className="sr-only" htmlFor={inputId}>
              Name or username
            </label>
            <input
              id={inputId}
              autoFocus
              value={draft}
              onChange={(e) => change(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setOpen(false);
                  toggle.current?.focus();
                }
              }}
              maxLength={MAX_QUERY}
              autoComplete="off"
              enterKeyHint="search"
              placeholder="Name or @username"
              className="h-10 w-full rounded-full border border-line-strong bg-paper pl-4 pr-10 text-sm outline-none placeholder:text-muted focus:border-ink focus:ring-1 focus:ring-ink"
            />
            {loading && (
              <span role="status" className="absolute right-3.5 top-1/2 -mt-2 h-4 w-4 animate-spin rounded-full border-2 border-line-strong border-t-ink">
                <span className="sr-only">Searching</span>
              </span>
            )}
          </form>

          {error && (
            <p role="alert" className="mb-0 mt-2 text-sm text-accent-fg">
              {error}
            </p>
          )}
          {!error && results?.people.length === 0 && (
            <p role="status" className="mb-0 mt-2 text-sm text-muted">
              No one matches &ldquo;{results.q}&rdquo;.
            </p>
          )}
          {!error && results && results.people.length > 0 && (
            <div className={`mt-1 ${loading ? "opacity-70" : ""}`}>
              {results.people.map((p) => (
                <div key={p.id} className="flex items-center gap-3 py-2">
                  <Avatar user={p} size={40} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/u/${p.username}`} className="block truncate text-sm font-semibold no-underline">
                      {p.displayName ?? p.username}
                    </Link>
                    <div className="truncate text-[13px] text-muted">@{p.username}</div>
                  </div>
                  {p.id !== meId && <FollowUserButton username={p.username} following={p.followedByMe} />}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
