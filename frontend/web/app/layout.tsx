import type { Metadata } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader } from "../components/SiteHeader";
import { getMe } from "../lib/session";
import { THEME_SCRIPT } from "../lib/theme";
import "./globals.css";

// Plus Jakarta Sans (OFL), variable weight, latin, from the @fontsource-variable package. It used to come
// from next/font/google, which downloads it from Google Fonts during every build; that broke deploys
// whenever Google answered with a font URL next/font couldn't read. Served from this site, with a
// size-matched fallback so text doesn't jump when the font arrives. globals.css uses --font-jakarta.
const jakarta = localFont({
  src: "../node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2",
  weight: "200 800",
  display: "swap",
  variable: "--font-jakarta",
});

export const metadata: Metadata = {
  title: { default: "canon", template: "%s · canon" },
  description: "Log and rate every version of the stories you love: games, shows, films, anime, manga, comics and books, connected as franchises.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const me = await getMe().catch(() => null);
  return (
    // The head script adds the "dark" class before React loads, so <html>'s class differs from the server's on purpose.
    <html lang="en" className={jakarta.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <SiteHeader me={me} />
        {children}
        <footer className="mx-auto max-w-[1120px] px-6 pb-12 pt-6 text-[13px] leading-relaxed text-muted">
          {/* The note on the left, the links stacked on the right; on narrow screens the links go under the note. */}
          <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-4 border-t border-line pt-6">
            <p className="m-0 max-w-[760px]">
              Catalogue data from Wikidata (CC0), TVmaze (CC BY-SA), Wikipedia (CC BY-SA) and Open Library. Covers and posters come from
              TVmaze and Open Library; the rest are placeholders until licensed artwork is loaded. People, logs and reviews in this
              development build are sample data.
            </p>
            <nav aria-label="Site" className="flex flex-col items-start gap-1 lg:items-end">
              <Link href="/franchises">Browse franchises</Link>
              <Link href="/credits">Credits</Link>
              <Link href="/privacy">Privacy</Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
