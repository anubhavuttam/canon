import type { Metadata } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader } from "../components/SiteHeader";
import { getMe } from "../lib/session";
import { THEME_SCRIPT } from "../lib/theme";
import "./globals.css";

// Inter (OFL), variable weight, latin, from the @fontsource-variable package: the open stand-in DESIGN.md
// names for Airbnb Cereal. Fonts don't come from next/font/google, which downloads them during every build
// and broke deploys whenever Google answered with a font URL next/font couldn't read. Served from this
// site, with a size-matched fallback so text doesn't jump when the font arrives. globals.css uses --font-inter.
const inter = localFont({
  src: "../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: { default: "canon", template: "%s · canon" },
  description: "Log and rate every version of the stories you love: games, shows, films, anime, manga, comics and books, connected as franchises.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const me = await getMe().catch(() => null);
  return (
    // The head script adds the "dark" class before React loads, so <html>'s class differs from the server's on purpose.
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <SiteHeader me={me} />
        {children}
        {/* Link columns over a legal band, on the page's own white (no contrast footer). One column on phones. */}
        <footer className="mt-6 border-t border-line">
          <div className="mx-auto max-w-[1120px] px-6">
            <div className="grid gap-x-6 gap-y-8 py-12 text-sm sm:grid-cols-3">
              <nav aria-labelledby="h-foot-explore" className="flex flex-col gap-3">
                <h2 id="h-foot-explore" className="m-0 text-sm font-semibold">Explore</h2>
                <Link href="/franchises" className="text-ink no-underline hover:underline">Browse franchises</Link>
                <Link href="/search" className="text-ink no-underline hover:underline">Search</Link>
                <Link href="/people" className="text-ink no-underline hover:underline">Find people</Link>
              </nav>
              <nav aria-labelledby="h-foot-canon" className="flex flex-col gap-3">
                <h2 id="h-foot-canon" className="m-0 text-sm font-semibold">canon</h2>
                <Link href="/credits" className="text-ink no-underline hover:underline">Credits</Link>
                <Link href="/privacy" className="text-ink no-underline hover:underline">Privacy</Link>
              </nav>
            </div>
            <div className="border-t border-line pb-10 pt-6">
              <p className="m-0 max-w-[760px] text-[13px] leading-relaxed text-muted">
                Catalogue data from Wikidata (CC0), TVmaze (CC BY-SA), Wikipedia (CC BY-SA) and Open Library. Covers and posters come
                from TVmaze and Open Library; the rest are placeholders until licensed artwork is loaded. People, logs and reviews in
                this development build are sample data.
              </p>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
