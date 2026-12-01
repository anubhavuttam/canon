import Link from "next/link";
import { MEDIA_PLURALS, MEDIA_TYPES, type MeDto, type MediaType } from "@canon/core";
import { AccountMenu } from "./AccountMenu";
import { SignOutButton } from "./SignOutButton";
import { Avatar, Icon, ICONS, Logo } from "./ui";

/** Top bar from the mockup: logo, one search box across every medium, Log something, account menu. */
export function SiteHeader({ me, q, medium }: { me: MeDto | null; q?: string; medium?: MediaType }) {
  const isEditor = me?.role === "editor" || me?.role === "admin";
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-6 py-[18px]">
        <Link href="/" className="flex items-center gap-2 text-accent no-underline hover:text-accent">
          <Logo />
          <span className="text-[22px] font-extrabold tracking-[-0.5px]">canon</span>
        </Link>

        <form
          action="/search"
          role="search"
          className="flex min-w-0 flex-[0_1_460px] items-center gap-3.5 rounded-full border border-line-strong py-1.5 pl-[22px] pr-1.5 shadow-[0_1px_2px_rgba(0,0,0,.08),0_4px_12px_rgba(0,0,0,.05)]"
        >
          <label className="flex min-w-0 flex-1 flex-col text-xs font-bold">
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
          <label className="flex flex-col text-xs font-bold">
            Medium
            <select name="medium" defaultValue={medium ?? ""} className="border-0 bg-transparent py-0.5 text-sm font-normal text-muted">
              <option value="">All</option>
              {MEDIA_TYPES.map((m) => (
                <option key={m} value={m}>
                  {MEDIA_PLURALS[m]}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" aria-label="Search" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent text-white">
            <Icon d={ICONS.search} size={16} strokeWidth={3} />
          </button>
        </form>

        <div className="flex items-center gap-2">
          {me && (
            <Link href="/log" className="rounded-full px-3.5 py-3 text-sm font-semibold no-underline hover:bg-soft">
              Log something
            </Link>
          )}
          {me ? (
            <AccountMenu>
              <summary
                aria-label="Account menu"
                className="flex h-11 cursor-pointer list-none items-center gap-2.5 rounded-full border border-line-strong bg-white py-1.5 pl-3.5 pr-1.5 hover:shadow-md [&::-webkit-details-marker]:hidden"
              >
                <Icon d={ICONS.menu} size={16} strokeWidth={2.5} />
                <Avatar user={me} size={32} />
              </summary>
              <nav
                aria-label="Account"
                className="absolute right-0 z-30 mt-2 flex w-56 flex-col rounded-xl border border-line-strong bg-white py-2 text-sm shadow-[0_6px_20px_rgba(0,0,0,.15)]"
              >
                <span className="px-4 pb-2 pt-1 text-xs text-muted">Signed in as @{me.username}</span>
                <Link href="/" className="px-4 py-2.5 font-semibold no-underline hover:bg-soft">Home</Link>
                <Link href={`/u/${me.username}`} className="px-4 py-2.5 font-semibold no-underline hover:bg-soft">Profile and stats</Link>
                <Link href={`/u/${me.username}/year/${new Date().getFullYear()}`} className="px-4 py-2.5 no-underline hover:bg-soft">
                  Year in review
                </Link>
                <Link href="/franchises" className="px-4 py-2.5 no-underline hover:bg-soft">Browse franchises</Link>
                <Link href="/people" className="px-4 py-2.5 no-underline hover:bg-soft">Find people</Link>
                <Link href="/settings" className="px-4 py-2.5 no-underline hover:bg-soft">Settings</Link>
                {isEditor && (
                  <Link href="/editor" className="border-t border-line px-4 py-2.5 no-underline hover:bg-soft">Editor tools</Link>
                )}
                <SignOutButton />
              </nav>
            </AccountMenu>
          ) : (
            <>
              <Link href="/sign-in" className="rounded-full px-3.5 py-3 text-sm font-semibold no-underline hover:bg-soft">
                Sign in
              </Link>
              <Link
                href="/sign-up"
                className="rounded-full bg-accent px-4 py-3 text-sm font-semibold text-white no-underline hover:text-white hover:opacity-90"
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
