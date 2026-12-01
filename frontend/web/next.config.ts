import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Shared workspace packages ship TypeScript source; Next compiles them.
  transpilePackages: ["@canon/core"],
  images: {
    remotePatterns: [],
  },
};

export default nextConfig;
