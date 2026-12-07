import type { ImageLoaderProps } from "next/image";

/**
 * Vercel builds only (next.config.ts). With vercel.json "services", Vercel's image optimizer is not in front of
 * the website, so Next's /_next/image falls through to the 404 page. Vercel serves it at /_vercel/image instead,
 * configured by "images" in vercel.json, which must list every width next.config.ts asks for.
 */
export default function vercelImageLoader({ src, width, quality }: ImageLoaderProps): string {
  return `/_vercel/image?url=${encodeURIComponent(src)}&w=${width}&q=${quality ?? 75}`;
}
