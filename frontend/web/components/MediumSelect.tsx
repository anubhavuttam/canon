"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { MEDIA_COLORS, MEDIA_ICONS, MEDIA_PLURALS, MEDIA_TYPES, type MediaType } from "@canon/core";
import { Icon, ICONS } from "./ui";

type Value = MediaType | "";
const OPTIONS: Value[] = ["", ...MEDIA_TYPES];
const name = (v: Value) => (v ? MEDIA_PLURALS[v] : "All");

/**
 * The header search's medium picker: a select-only combobox (WAI-ARIA pattern) with an animated list.
 * Arrow keys, Home/End and typing a letter move through it; Enter or Space picks; Escape closes.
 * The choice goes to the search form through a hidden input, the same `medium` field the old <select> sent.
 */
export function MediumSelect({ defaultValue = "" }: { defaultValue?: Value }) {
  const [value, setValue] = useState<Value>(defaultValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const labelId = `${id}-label`;
  const buttonId = `${id}-button`;
  const listId = `${id}-list`;
  const optionId = (i: number) => `${id}-option-${i}`;

  // A click anywhere else closes it.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const openAt = (i: number) => {
    setActive(i);
    setOpen(true);
  };
  const choose = (i: number) => {
    setValue(OPTIONS[i] ?? "");
    setOpen(false);
  };
  /** The next option whose name starts with this letter, after the current one. */
  const findByLetter = (letter: string, from: number) => {
    for (let step = 1; step <= OPTIONS.length; step++) {
      const i = (from + step) % OPTIONS.length;
      if (name(OPTIONS[i] ?? "").toLowerCase().startsWith(letter.toLowerCase())) return i;
    }
    return -1;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const last = OPTIONS.length - 1;
    const current = open ? active : OPTIONS.indexOf(value);
    const letter = e.key.length === 1 && /\S/.test(e.key) ? findByLetter(e.key, current) : -1;
    if (letter >= 0) {
      e.preventDefault();
      return openAt(letter);
    }
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openAt(current);
      } else if (e.key === "Home" || e.key === "End") {
        e.preventDefault();
        openAt(e.key === "Home" ? 0 : last);
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive(Math.min(last, active + 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive(Math.max(0, active - 1));
        break;
      case "Home":
      case "End":
        e.preventDefault();
        setActive(e.key === "Home" ? 0 : last);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        choose(active);
        break;
      case "Escape":
        e.preventDefault();
        setOpen(false);
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  };

  return (
    <div
      ref={root}
      data-open={open}
      className="relative -mx-3 -my-1 flex shrink-0 flex-col rounded-full px-3 py-1 hover:bg-ink/[.04] has-[:focus-visible]:bg-ink/[.06] data-[open=true]:bg-ink/[.06]"
    >
      <input type="hidden" name="medium" value={value} />
      <label id={labelId} htmlFor={buttonId} className="cursor-pointer text-xs font-bold">
        Medium
      </label>
      <button
        id={buttonId}
        type="button"
        role="combobox"
        aria-labelledby={labelId}
        aria-haspopup="listbox"
        aria-controls={listId}
        aria-expanded={open}
        aria-activedescendant={open ? optionId(active) : undefined}
        onClick={() => (open ? setOpen(false) : openAt(OPTIONS.indexOf(value)))}
        onKeyDown={onKeyDown}
        className="flex min-w-[6.25rem] cursor-pointer items-center sm:min-w-[7.25rem] justify-between gap-2 py-0.5 text-left text-sm outline-none"
      >
        <span className={`flex items-center gap-1.5 ${value ? "text-ink" : "text-muted"}`}>
          {value && <span aria-hidden="true" className="h-2 w-2 rounded-[3px]" style={{ background: MEDIA_COLORS[value] }} />}
          {name(value)}
        </span>
        <Icon
          d="M6 9l6 6 6-6"
          size={14}
          strokeWidth={2.5}
          className={`text-muted transition-transform duration-200 ease-out ${open ? "rotate-180" : ""}`}
        />
      </button>

      {/* Always rendered, so it can animate out as well as in; hidden (and out of the tab order) when closed. */}
      <ul
        id={listId}
        role="listbox"
        aria-labelledby={labelId}
        className={`absolute right-0 top-[calc(100%+14px)] z-40 m-0 w-64 origin-top-right list-none rounded-2xl border border-line bg-surface p-1.5 shadow-[var(--elev-menu)] transition-[opacity,transform,visibility] duration-200 ease-[cubic-bezier(.2,.9,.3,1)] ${
          open ? "visible translate-y-0 scale-100 opacity-100" : "invisible -translate-y-1.5 scale-[.96] opacity-0"
        }`}
      >
        {OPTIONS.map((o, i) => {
          const selected = o === value;
          const color = o ? MEDIA_COLORS[o] : null;
          return (
            <li
              key={o || "all"}
              id={optionId(i)}
              role="option"
              aria-selected={selected}
              onPointerEnter={() => setActive(i)}
              // Keep focus on the combobox, so the keyboard keeps working after a click.
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(i)}
              // Options drift in one after another as it opens; they leave together.
              style={{ transitionDelay: open ? `${40 + i * 16}ms` : "0ms" }}
              className={`flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 text-sm transition-[opacity,transform] duration-200 ease-out ${
                open ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"
              } ${i === active ? "bg-soft" : ""}`}
            >
              <span
                aria-hidden="true"
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-[10px] ${color ? "" : "bg-ink/[.07] text-ink"}`}
                style={color ? { background: `color-mix(in srgb, ${color} 14%, transparent)`, color } : undefined}
              >
                <Icon d={MEDIA_ICONS[o || "all"]} size={17} strokeWidth={2} />
              </span>
              <span className={`flex-1 ${selected ? "font-semibold" : ""}`}>{o ? MEDIA_PLURALS[o] : "All mediums"}</span>
              <Icon d={ICONS.check} size={16} strokeWidth={2.5} className={selected ? "text-ink" : "invisible"} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
