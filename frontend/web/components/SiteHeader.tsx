import Link from "next/link";
import type { MeDto } from "@canon/core";
import { AccountMenu } from "./AccountMenu";
import { HeaderSearch } from "./HeaderSearch";
import { ThemeToggle } from "./ThemeToggle";
import { Icon, ICONS, Wordmark } from "./ui";

/** On phones, the items that step aside while the search field is open. */
const YIELD_TO_SEARCH = "max-sm:group-has-[[data-search]:focus-within]/header:hidden";

/**
 * Top bar: the wordmark on the left; on the right, in order, search (widens on hover), the theme switch,
 * Log something and Start a list (equal widths), and the account menu (opens on hover). Signed out, Sign in
 * and Sign up take the buttons' and the account menu's places.
 */
export function SiteHeader({ me }: { me: MeDto | null }) {
  const isEditor = me?.role === "editor" || me?.role === "admin";
  return (
    <header className="border-b border-line">
      <div className="group/header mx-auto flex max-w-[1120px] items-center justify-between gap-3 px-4 py-[18px] sm:px-6">
        <Link href="/" aria-label="canon home" className="-mx-1 shrink-0 rounded-md px-1 py-1 no-underline hover:text-accent-fg">
          <Wordmark className="text-[24px] sm:text-[26px]" />
        </Link>

        <div className="flex min-w-0 items-center gap-1 sm:gap-2">
          <HeaderSearch />
          <div className={YIELD_TO_SEARCH}>
            <ThemeToggle />
          </div>
          {me ? (
            <>
              {/* Two equal columns, so both buttons are as wide as the wider one. Icons only on phones. */}
              <div className={`grid shrink-0 grid-cols-2 gap-1 sm:gap-2 ${YIELD_TO_SEARCH}`}>
                <Link
                  href="/log"
                  aria-label="Log something"
                  className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-accent px-3 text-sm font-semibold text-on-accent no-underline hover:bg-accent-hover hover:text-on-accent sm:px-4"
                >
                  <Icon d={ICONS.plus} size={15} strokeWidth={3} />
                  <span aria-hidden="true" className="max-sm:hidden">
                    Log<span className="max-md:hidden"> something</span>
                  </span>
                </Link>
                <Link
                  href="/lists/new"
                  aria-label="Start a list"
                  className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-ink/[.06] px-3 text-sm font-semibold no-underline hover:bg-ink/[.1] sm:px-4"
                >
                  <Icon d={ICONS.list} size={16} strokeWidth={2.4} />
                  <span aria-hidden="true" className="max-sm:hidden md:hidden">
                    List
                  </span>
                  <span aria-hidden="true" className="max-md:hidden">
                    Start a list
                  </span>
                </Link>
              </div>
              <div className={YIELD_TO_SEARCH}>
                <AccountMenu
                  user={{ username: me.username, displayName: me.displayName, avatarColor: me.avatarColor }}
                  year={new Date().getFullYear()}
                  isEditor={isEditor}
                />
              </div>
            </>
          ) : (
            <>
              <Link
                href="/sign-in"
                className={`flex h-11 items-center rounded-full px-3.5 text-sm font-semibold no-underline hover:bg-ink/[.06] ${YIELD_TO_SEARCH}`}
              >
                Sign in
              </Link>
              <Link
                href="/sign-up"
                className={`flex h-11 shrink-0 items-center rounded-full bg-accent px-4 text-sm font-semibold text-on-accent no-underline hover:bg-accent-hover hover:text-on-accent ${YIELD_TO_SEARCH}`}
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
