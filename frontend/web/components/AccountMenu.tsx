"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { MEDIA_ICONS, type UserSummary } from "@canon/core";
import { SignOutButton } from "./SignOutButton";
import { Avatar, Icon, ICONS } from "./ui";

type User = Pick<UserSummary, "username" | "displayName" | "avatarColor">;
type Item = { href: string; label: string; icon: string; divider?: boolean };

const noSubscribe = () => () => {};

/**
 * The header's account menu: the avatar and name, opening an animated panel of icon rows. A mouse opens
 * it by hovering (it closes a moment after the pointer leaves); a tap or a key press opens it too.
 * After hydration it is a WAI-ARIA menu button: arrow keys, Home/End and typing a letter move through it,
 * Escape closes it and returns focus, Tab closes it, and a click outside or picking a page closes it
 * (the header stays mounted across navigations). Before hydration, and without JavaScript, it is a plain
 * <details>, so it still opens.
 */
export function AccountMenu({ user, year, isEditor }: { user: User; year: number; isEditor: boolean }) {
  // False while rendering on the server and hydrating, true once the client has taken over.
  const enhanced = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** How the last press on the button came: a mouse that hovered it open shouldn't close it by clicking. */
  const pointerType = useRef<string>("");
  const id = useId();
  const name = user.displayName ?? user.username;

  const items: Item[] = [
    { href: "/", label: "Home", icon: ICONS.home },
    { href: `/u/${user.username}`, label: "Profile and stats", icon: ICONS.user },
    { href: `/u/${user.username}/year/${year}`, label: "Year in review", icon: ICONS.calendar },
    { href: "/franchises", label: "Browse franchises", icon: MEDIA_ICONS.all },
    { href: "/people", label: "Find people", icon: ICONS.users },
    { href: "/settings", label: "Settings", icon: ICONS.sliders },
    ...(isEditor ? [{ href: "/editor", label: "Editor tools", icon: ICONS.pencil, divider: true }] : []),
  ];

  // A click anywhere else closes it.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const menuItems = () => [...(menu.current?.querySelectorAll<HTMLElement>("[role=menuitem]:not(:disabled)") ?? [])];
  /** Opens the menu and moves focus into it (the panel must be visible before it can take focus). */
  const openAndFocus = (which: "first" | "last") => {
    flushSync(() => setOpen(true));
    const all = menuItems();
    all[which === "first" ? 0 : all.length - 1]?.focus();
  };
  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) button.current?.focus();
  };

  // Hover: open on entering, close shortly after leaving, so crossing the gap to the panel doesn't close it.
  const cancelClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const onPointerEnter = (e: { pointerType: string }) => {
    if (e.pointerType !== "mouse") return;
    cancelClose();
    setOpen(true);
  };
  const onPointerLeave = (e: { pointerType: string }) => {
    if (e.pointerType !== "mouse") return;
    cancelClose();
    closeTimer.current = setTimeout(() => {
      // Hovering the rows focuses them; hand focus back to the button so it isn't lost when the panel hides.
      if (menu.current?.contains(document.activeElement)) button.current?.focus({ preventScroll: true });
      setOpen(false);
    }, 180);
  };
  useEffect(() => cancelClose, []);

  const onButtonKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      openAndFocus(e.key === "ArrowDown" ? "first" : "last");
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      close(true);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };
  const onMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const all = menuItems();
    const i = all.indexOf(document.activeElement as HTMLElement);
    const focus = (n: number) => all[(n + all.length) % all.length]?.focus();
    if (e.key === "ArrowDown") focus(i + 1);
    else if (e.key === "ArrowUp") focus(i < 0 ? -1 : i - 1);
    else if (e.key === "Home") focus(0);
    else if (e.key === "End") focus(-1);
    else if (e.key === "Escape") close(true);
    else if (e.key === "Tab") return setOpen(false);
    else if (e.key === " " && (e.target as Element).matches("a")) (e.target as HTMLElement).click();
    else if (e.key.length === 1 && /\S/.test(e.key)) {
      // Typing a letter jumps to the next item that starts with it.
      const next = [...all.slice(i + 1), ...all.slice(0, i + 1)].find((el) => el.textContent?.trim().toLowerCase().startsWith(e.key.toLowerCase()));
      next?.focus();
    } else return;
    e.preventDefault();
  };
  // Picking a page closes the menu; Sign out keeps it open, so a failure shows where you clicked.
  const onMenuClick = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest("a")) setOpen(false);
  };

  const trigger = (
    <>
      <Avatar user={user} size={30} />
      {/* The name shows from 1024 px; below that the avatar alone keeps the header on one line. */}
      <span className="max-w-[140px] truncate text-sm font-semibold max-lg:sr-only">{name}</span>
      <span className="sr-only"> account menu</span>
      {/* Points down; turns over while the menu is open. */}
      <Icon
        d={ICONS.chevron}
        size={13}
        strokeWidth={3}
        className={`text-muted transition-transform duration-200 ease-out max-sm:hidden ${open ? "-rotate-90" : "rotate-90"}`}
      />
    </>
  );
  const triggerClass =
    "flex h-11 list-none items-center gap-2 rounded-full border border-line-strong bg-surface py-1 pl-1 pr-1 hover:shadow-[var(--elev-pill)] aria-expanded:shadow-[var(--elev-pill)] focus-visible:outline-offset-[3px] sm:pr-3 [&::-webkit-details-marker]:hidden";
  // The gap above the panel is bridged (before:), so the pointer can cross it without leaving the menu.
  const panelClass =
    "absolute right-0 top-[calc(100%+8px)] z-40 w-64 origin-top-right rounded-2xl border border-line bg-surface p-1.5 text-sm shadow-[var(--elev-menu)] before:absolute before:inset-x-0 before:-top-3 before:h-3 before:content-['']";
  const rowClass = "flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-ink no-underline outline-none";
  const tile = (d: string) => (
    <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-ink/[.07]">
      <Icon d={d} size={17} strokeWidth={2} />
    </span>
  );
  const header = (
    <div className="flex items-center gap-3 px-2 pb-2.5 pt-1.5">
      <Avatar user={user} size={36} />
      <div className="min-w-0">
        <div className="truncate font-semibold">{user.displayName ?? user.username}</div>
        <div className="truncate text-xs text-muted">Signed in as @{user.username}</div>
      </div>
    </div>
  );
  const separator = <div role="separator" className="mx-2 my-1 h-px bg-line" />;

  // Before hydration, and without JavaScript: the same panel inside a <details>.
  if (!enhanced) {
    return (
      <details className="relative">
        <summary className={triggerClass}>
          {trigger}
        </summary>
        <nav aria-label="Account" className={panelClass}>
          {header}
          {separator}
          {items.map((item) => (
            <div key={item.href}>
              {item.divider && separator}
              <Link href={item.href} className={`${rowClass} hover:bg-soft`}>
                {tile(item.icon)}
                {item.label}
              </Link>
            </div>
          ))}
          {separator}
          <SignOutButton icon={tile(ICONS["sign-out"])} className={`${rowClass} hover:bg-soft`} />
        </nav>
      </details>
    );
  }

  // Each row drifts in a moment after the one above it as the menu opens; they leave together.
  const stagger = (i: number) => ({ transitionDelay: open ? `${40 + i * 16}ms` : "0ms" });
  const rowMotion = `transition-[opacity,transform] duration-200 ease-out ${open ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"}`;
  // Hovering a row focuses it, so the mouse and the keyboard share one highlight.
  const hoverFocus = (e: { currentTarget: HTMLElement }) => e.currentTarget.focus({ preventScroll: true });

  return (
    <div ref={root} className="relative" onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
      <button
        ref={button}
        id={`${id}-button`}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        onPointerDown={(e) => (pointerType.current = e.pointerType)}
        // A keyboard press (detail 0) opens straight onto the first item; a mouse click leaves focus on the button.
        // A mouse has already opened it by hovering, so its click keeps it open instead of closing it.
        onClick={(e) => {
          const mouse = e.detail > 0 && pointerType.current === "mouse";
          if (open) {
            if (!mouse) setOpen(false);
          } else if (e.detail === 0) openAndFocus("first");
          else setOpen(true);
        }}
        onKeyDown={onButtonKeyDown}
        className={triggerClass}
      >
        {trigger}
      </button>

      {/*
        Always rendered, so it can animate out as well as in; hidden (and out of the tab order) when closed.
        It turns visible at once on opening, so focus can move into it straight away, and only hides once it has faded out.
      */}
      <div
        className={`${panelClass} duration-200 ease-[cubic-bezier(.2,.9,.3,1)] ${
          open
            ? "visible translate-y-0 scale-100 opacity-100 transition-[opacity,transform]"
            : "invisible -translate-y-1.5 scale-[.96] opacity-0 transition-[opacity,transform,visibility]"
        }`}
      >
        {/* Who is signed in sits above the menu itself: it's information, not something to pick. */}
        <div style={stagger(0)} className={rowMotion}>
          {header}
        </div>
        <div aria-hidden="true" className="mx-2 my-1 h-px bg-line" />
        {/* eslint-disable-next-line jsx-a11y/interactive-supports-focus -- focus moves between the items (roving tabindex), never to the menu itself */}
        <div ref={menu} id={`${id}-menu`} role="menu" aria-labelledby={`${id}-button`} onKeyDown={onMenuKeyDown} onClick={onMenuClick}>
          {items.map((item, i) => (
            <div key={item.href} role="none" style={stagger(i + 1)} className={rowMotion}>
              {item.divider && separator}
              <Link href={item.href} role="menuitem" tabIndex={-1} onPointerMove={hoverFocus} className={`${rowClass} focus:bg-soft`}>
                {tile(item.icon)}
                {item.label}
              </Link>
            </div>
          ))}
          {separator}
          <div role="none" style={stagger(items.length + 1)} className={rowMotion}>
            <SignOutButton
              role="menuitem"
              tabIndex={-1}
              onPointerMove={hoverFocus}
              icon={tile(ICONS["sign-out"])}
              className={`${rowClass} focus:bg-soft`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
