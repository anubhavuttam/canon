import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader } from "../components/SiteHeader";
import { personalApi } from "../lib/api";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "canon", template: "%s · canon" },
  description: "Log and rate every version of the stories you love: games, shows, films, anime, manga, comics and books, connected as franchises.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const me = await personalApi.me().catch(() => null);
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <SiteHeader me={me} />
        {children}
        <footer className="mx-auto max-w-[1120px] px-6 pb-10 pt-6 text-[13px] text-muted">
          <div className="border-t border-line pt-6">
            Catalogue data from Wikidata (CC0), TVmaze (CC BY-SA), TMDB, IGDB, Open Library and the Grand Comics Database. Posters are
            placeholders until licensed artwork is loaded. People, logs and reviews in this development build are sample data.{" "}
            <Link href="/franchises">Browse franchises</Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
