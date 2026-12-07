/**
 * Hosts the catalogue takes covers from (data-engineering/src/canon_data/sources). Covers from these go
 * through the image optimizer: resized to the size shown, converted to WebP and cached by the CDN, instead
 * of each visitor downloading the full-size original from a slow third-party host. A cover from any other
 * host is shown as it is. next.config.ts reads this list too, so the two can't drift apart.
 */
export const COVER_HOSTS = ["covers.openlibrary.org", "static.tvmaze.com", "image.tmdb.org", "images.igdb.com"] as const;

const optimized = new Set<string>(COVER_HOSTS);

export function isOptimizedCover(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && optimized.has(hostname);
  } catch {
    return false;
  }
}
