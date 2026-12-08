"use client";

import { useRef } from "react";
import { Icon, ICONS } from "./ui";

/**
 * The header's search: a round Rausch search button (the search orb) that widens into a pill-shaped field
 * while the pointer is over it, while it has focus, or while it holds text. The field's width animates, so
 * the other header items slide over to make room. Phones have no hover, so a tap opens it, and the other items step aside (SiteHeader).
 */
export function HeaderSearch() {
  const input = useRef<HTMLInputElement>(null);
  return (
    <form action="/search" role="search" data-search className="group/search flex">
      <label
        className={[
          "relative flex h-11 w-11 items-center overflow-hidden rounded-full border border-transparent",
          "transition-[width,background-color,border-color,box-shadow] duration-300 ease-[cubic-bezier(.2,.9,.3,1)]",
          // Open: hovered, focused, or holding text (the placeholder is gone once something is typed).
          "group-hover/search:w-48 group-focus-within/search:w-48 has-[input:not(:placeholder-shown)]:w-48 lg:group-hover/search:w-56 lg:group-focus-within/search:w-56 lg:has-[input:not(:placeholder-shown)]:w-56",
          "group-hover/search:border-line-strong group-hover/search:bg-surface group-hover/search:shadow-[var(--elev-pill)]",
          "group-focus-within/search:border-edge group-focus-within/search:bg-surface group-focus-within/search:shadow-[var(--elev-pill-hover)]",
          "has-[input:not(:placeholder-shown)]:border-line-strong has-[input:not(:placeholder-shown)]:bg-surface",
        ].join(" ")}
      >
        <span className="sr-only">Search</span>
        <input
          ref={input}
          type="search"
          name="q"
          placeholder="Search any story"
          autoComplete="off"
          className="h-full min-w-0 flex-1 border-0 bg-transparent pl-4 pr-12 text-sm text-ink outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          type="submit"
          aria-label="Search"
          // With nothing typed, the button opens the field instead of searching for nothing.
          onClick={(e) => {
            if (!input.current?.value.trim()) {
              e.preventDefault();
              input.current?.focus();
            }
          }}
          className="absolute right-[3px] top-[3px] grid h-9 w-9 place-items-center rounded-full bg-accent text-on-accent hover:bg-accent-hover"
        >
          <Icon d={ICONS.search} size={16} strokeWidth={2.8} />
        </button>
      </label>
    </form>
  );
}
