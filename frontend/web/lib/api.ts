import { createApiClient } from "@canon/core";

// Server components call the API directly. In production put the API behind
// the same domain or an internal URL and cache public pages (ISR / CDN).
const baseUrl = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export const api = createApiClient(baseUrl, {
  fetch: (input, init) => fetch(input, { ...init, next: { revalidate: 60 } } as RequestInit),
});
