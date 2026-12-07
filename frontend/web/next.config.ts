import type { NextConfig } from "next";
import { COVER_HOSTS } from "./lib/cover-hosts";

const apiUrl = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  // The end-to-end tests build into their own folder, so a running `next dev` keeps working.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // ESLint runs from the repo root (`pnpm lint`) and in CI, so a deploy doesn't lint again.
  eslint: { ignoreDuringBuilds: true },
  // Shared workspace packages ship TypeScript source; Next compiles them.
  transpilePackages: ["@canon/core"],
  images: {
    remotePatterns: COVER_HOSTS.map((hostname) => ({ protocol: "https" as const, hostname })),
    // Covers never change at a given address, so keep each resized copy for a month. Fewer widths than
    // the default means fewer distinct copies to make (Vercel counts each one against the plan).
    minimumCacheTTL: 60 * 60 * 24 * 31,
    imageSizes: [32, 64, 96, 128, 192, 256, 384],
    deviceSizes: [640, 828, 1080],
  },
  // The browser only ever talks to this site. /api/* is passed to the API server, so the
  // sign-in cookie is first-party and no cross-origin cookies or CORS are needed.
  async rewrites() {
    // On Vercel, vercel.json sends /api/* to the API service before Next.js sees it.
    if (process.env.VERCEL) return [];
    return [
      { source: "/api/auth/:path*", destination: `${apiUrl}/api/auth/:path*` },
      { source: "/api/:path*", destination: `${apiUrl}/:path*` },
    ];
  },
};

export default nextConfig;
