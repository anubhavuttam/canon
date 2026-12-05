"use client";

import { useSyncExternalStore } from "react";
import { THEME_KEY } from "../lib/theme";
import { Icon, ICONS } from "./ui";

const root = () => document.documentElement;
const isDark = () => root().classList.contains("dark");
/** The theme lives on <html> (the head script and the system setting can change it too), so watch its class. */
const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(root(), { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
};

/** Light/dark switch in the header. The choice is remembered on this device. */
export function ThemeToggle() {
  // The server can't know the theme, so it renders without a pressed state and the browser fills it in.
  const dark = useSyncExternalStore(subscribe, isDark, () => null);

  const toggle = () => {
    const next = !isDark();
    const html = root();
    html.classList.add("theme-switching");
    html.classList.toggle("dark", next);
    try {
      localStorage.setItem(THEME_KEY, next ? "dark" : "light");
    } catch {
      // Storage blocked: the switch still works for this visit.
    }
    // Let the new colours paint before hover transitions come back.
    requestAnimationFrame(() => requestAnimationFrame(() => html.classList.remove("theme-switching")));
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Dark theme"
      aria-pressed={dark ?? undefined}
      title={dark === null ? "Switch theme" : dark ? "Switch to light theme" : "Switch to dark theme"}
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink hover:bg-ink/[.06]"
    >
      {/* Shown by the theme class, so the right icon is there from the first paint. */}
      <Icon d={ICONS.moon} size={18} strokeWidth={2} className="dark:hidden" />
      <Icon d={ICONS.sun} size={18} strokeWidth={2} className="hidden dark:block" />
    </button>
  );
}
