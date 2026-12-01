import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader } from "../components/SiteHeader";
import { getMe } from "../lib/session";
import "./globals.css";

// Self-hosted at build time (no request to Google per visit, no render-blocking stylesheet), with a
// size-matched fallback so text doesn't jump when the font arrives. globals.css uses --font-jakarta.
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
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
    <html lang="en" className={jakarta.variable}>
      <body className="min-h-screen font-sans antialiased">
        <SiteHeader me={me} />
        {children}
        <footer className="mx-auto max-w-[1120px] px-6 pb-10 pt-6 text-[13px] text-muted">
          <div className="border-t border-line pt-6">
            Catalogue data from Wikidata (CC0), TVmaze (CC BY-SA), Wikipedia (CC BY-SA), Open Library, TMDB, IGDB and the Grand Comics
            Database. Covers and posters come from TVmaze and Open Library; the rest are placeholders until licensed artwork is loaded.
            People, logs and reviews in this development build are sample data.{" "}
            <Link href="/franchises">Browse franchises</Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
