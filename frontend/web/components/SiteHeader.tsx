import Link from "next/link";
import type { MeDto, MediaType } from "@canon/core";
import { AccountMenu } from "./AccountMenu";
import { MediumSelect } from "./MediumSelect";
import { ThemeToggle } from "./ThemeToggle";
import { Icon, ICONS, Wordmark } from "./ui";

/**
 * Top bar: the wordmark, one search box across every medium, theme switch, Log something, account menu.
 * Below 1024 px the search box takes its own full-width row under the wordmark and actions.
 */
export function SiteHeader({ me, q, medium }: { me: MeDto | null; q?: string; medium?: MediaType }) {
  const isEditor = me?.role === "editor" || me?.role === "admin";
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-x-4 gap-y-3 px-6 py-[18px]">
        <Link href="/" aria-label="canon home" className="-mx-1 rounded-md px-1 py-1 no-underline hover:text-accent-fg">
          <Wordmark className="text-[26px]" />
        </Link>

        {/* The fields have no focus box of their own: the pill lifts, and the field in use gets a soft fill. */}
        <form
          action="/search"
          role="search"
          className="order-last flex min-w-0 basis-full items-center gap-3.5 rounded-full border border-line-strong bg-surface py-1.5 pl-[22px] pr-1.5 shadow-[var(--elev-pill)] hover:shadow-[var(--elev-pill-hover)] has-[:focus-visible]:border-edge has-[:focus-visible]:shadow-[var(--elev-pill-hover)] has-[[aria-expanded=true]]:shadow-[var(--elev-pill-hover)] lg:order-none lg:flex-[0_1_460px]"
        >
          <label className="-mx-3 -my-1 flex min-w-0 flex-1 cursor-text flex-col rounded-full px-3 py-1 text-xs font-bold has-[:focus-visible]:bg-ink/[.06]">
            Find
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Any story, any medium"
              className="min-w-0 border-0 bg-transparent py-0.5 text-sm font-normal text-ink outline-none placeholder:text-muted"
            />
          </label>
          <span aria-hidden="true" className="h-7 w-px bg-line-strong" />
          <MediumSelect defaultValue={medium ?? ""} />
          <button
            type="submit"
            aria-label="Search"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent text-on-accent hover:bg-accent-hover focus-visible:outline-offset-[3px]"
          >
            <Icon d={ICONS.search} size={16} strokeWidth={3} />
          </button>
        </form>

        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          {me && (
            <Link href="/log" className="rounded-full px-3.5 py-3 text-sm font-semibold no-underline hover:bg-ink/[.06]">
              {/* Just "Log" on phones, so the actions fit beside the wordmark. */}
              Log<span className="max-sm:sr-only"> something</span>
            </Link>
          )}
          {me ? (
            <AccountMenu
              user={{ username: me.username, displayName: me.displayName, avatarColor: me.avatarColor }}
              year={new Date().getFullYear()}
              isEditor={isEditor}
            />
          ) : (
            <>
              <Link href="/sign-in" className="rounded-full px-3.5 py-3 text-sm font-semibold no-underline hover:bg-ink/[.06]">
                Sign in
              </Link>
              <Link
                href="/sign-up"
                className="rounded-full bg-accent px-4 py-3 text-sm font-semibold text-on-accent no-underline hover:text-on-accent hover:bg-accent-hover"
              >
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
