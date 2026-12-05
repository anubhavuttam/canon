"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Icon, ICONS } from "./ui";

export interface SelectOption {
  value: string;
  /** The name in the list. */
  label: string;
  /** A shorter name for the button, if it differs ("All" for "All mediums"). */
  short?: string;
  /** An icon path for the option's tile; with `color`, the tile is tinted in that colour. */
  icon?: string;
  color?: string;
  /** Shown but can't be picked, e.g. already chosen in another field. */
  disabled?: boolean;
}

/** The chevron that turns over while a dropdown is open. */
export function Chevron({ open }: { open: boolean }) {
  return (
    <Icon
      d="M6 9l6 6 6-6"
      size={14}
      strokeWidth={2.5}
      className={`shrink-0 text-muted transition-transform duration-200 ease-out ${open ? "rotate-180" : ""}`}
    />
  );
}

/**
 * canon's dropdown: a select-only combobox (WAI-ARIA pattern) with an animated list, used by the header's Medium
 * picker and the log dialog's Platform. Arrow keys, Home/End and typing a letter move through it; Enter or Space
 * picks; Escape and Tab close it; a click outside closes it. With `name`, the value also goes to the surrounding
 * form through a hidden input. The look of the wrapper, label, button and list position comes from the caller.
 */
export function Select({
  value,
  onChange,
  options,
  label,
  name,
  className = "",
  labelClassName = "",
  buttonClassName = "",
  listClassName = "",
  renderValue,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  label: ReactNode;
  name?: string;
  /** The wrapper, which also positions the list. */
  className?: string;
  labelClassName?: string;
  buttonClassName?: string;
  /** Where the list sits and how wide it is, e.g. "right-0 top-[calc(100%+14px)] w-64". */
  listClassName?: string;
  /** The button's content. By default, the option's name and a chevron. */
  renderValue?: (option: SelectOption | undefined, open: boolean) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const labelId = `${id}-label`;
  const buttonId = `${id}-button`;
  const listId = `${id}-list`;
  const optionId = (i: number) => `${id}-option-${i}`;
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const current = options[index];
  const enabled = (i: number) => Boolean(options[i]) && !options[i]?.disabled;
  /** The nearest option that can be picked, going from `i` in `step` direction (1 or -1). */
  const nearest = (i: number, step: number) => {
    for (let j = i; j >= 0 && j < options.length; j += step) if (enabled(j)) return j;
    return -1;
  };

  // In a long list that scrolls, keep the active option in view as the keyboard moves through it.
  const activeId = optionId(active);
  useEffect(() => {
    if (open) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [open, activeId]);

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
    if (!enabled(i)) return;
    onChange(options[i]!.value);
    setOpen(false);
  };
  /** The next option whose name starts with this letter, after the current one. */
  const findByLetter = (letter: string, from: number) => {
    for (let step = 1; step <= options.length; step++) {
      const i = (from + step) % options.length;
      if (enabled(i) && options[i]?.label.toLowerCase().startsWith(letter.toLowerCase())) return i;
    }
    return -1;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const last = options.length - 1;
    const from = open ? active : index;
    const letter = e.key.length === 1 && /\S/.test(e.key) ? findByLetter(e.key, from) : -1;
    if (letter >= 0) {
      e.preventDefault();
      return openAt(letter);
    }
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openAt(from);
      } else if (e.key === "Home" || e.key === "End") {
        e.preventDefault();
        openAt(e.key === "Home" ? nearest(0, 1) : nearest(last, -1));
      }
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((a) => (nearest(a + 1, 1) < 0 ? a : nearest(a + 1, 1)));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((a) => (nearest(a - 1, -1) < 0 ? a : nearest(a - 1, -1)));
        break;
      case "Home":
      case "End":
        e.preventDefault();
        setActive(e.key === "Home" ? nearest(0, 1) : nearest(last, -1));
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
    <div ref={root} data-open={open} className={`relative ${className}`}>
      {name && <input type="hidden" name={name} value={value} />}
      <label id={labelId} htmlFor={buttonId} className={labelClassName}>
        {label}
      </label>
      <button
        id={buttonId}
        type="button"
        role="combobox"
        aria-labelledby={labelId}
        aria-haspopup="listbox"
        aria-controls={listId}
        aria-expanded={open}
        aria-activedescendant={open ? activeId : undefined}
        onClick={() => (open ? setOpen(false) : openAt(index))}
        onKeyDown={onKeyDown}
        className={`text-left ${buttonClassName}`}
      >
        {renderValue ? (
          renderValue(current, open)
        ) : (
          <>
            <span className="truncate">{current ? (current.short ?? current.label) : ""}</span>
            <Chevron open={open} />
          </>
        )}
      </button>

      {/* Always rendered, so it can animate out as well as in; hidden (and out of the tab order) when closed. */}
      <ul
        id={listId}
        role="listbox"
        aria-labelledby={labelId}
        className={`absolute z-40 m-0 list-none rounded-2xl border border-line bg-surface p-1.5 shadow-[var(--elev-menu)] transition-[opacity,transform,visibility] duration-200 ease-[cubic-bezier(.2,.9,.3,1)] ${listClassName} ${
          open ? "visible translate-y-0 scale-100 opacity-100" : "invisible -translate-y-1.5 scale-[.96] opacity-0"
        }`}
      >
        {options.map((o, i) => {
          const selected = i === index;
          return (
            // eslint-disable-next-line jsx-a11y/click-events-have-key-events -- the keyboard works on the combobox (aria-activedescendant); options never get focus
            <li
              key={o.value || "none"}
              id={optionId(i)}
              role="option"
              aria-selected={selected}
              aria-disabled={o.disabled || undefined}
              onPointerEnter={() => enabled(i) && setActive(i)}
              // Keep focus on the combobox, so the keyboard keeps working after a click.
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(i)}
              // Options drift in one after another as it opens; they leave together.
              style={{ transitionDelay: open ? `${40 + i * 16}ms` : "0ms" }}
              className={`flex items-center gap-3 rounded-xl px-2 text-sm transition-[opacity,transform] duration-200 ease-out ${o.disabled ? "text-muted/60" : "text-ink"} ${o.icon ? "py-1.5" : "py-2.5 pl-3"} ${
                open ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"
              } ${i === active ? "bg-soft" : ""}`}
            >
              {o.icon && (
                <span
                  aria-hidden="true"
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-[10px] ${o.color ? "" : "bg-ink/[.07] text-ink"}`}
                  style={o.color ? { background: `color-mix(in srgb, ${o.color} 14%, transparent)`, color: o.color } : undefined}
                >
                  <Icon d={o.icon} size={17} strokeWidth={2} />
                </span>
              )}
              <span className={`flex-1 ${selected ? "font-semibold" : ""}`}>{o.label}</span>
              <Icon d={ICONS.check} size={16} strokeWidth={2.5} className={selected ? "text-ink" : "invisible"} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
