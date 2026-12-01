import { headers } from "next/headers";
import { createApiClient } from "@canon/core";

// Server components call the API directly. In production put the API behind
// the same domain or an internal URL and cache public pages (ISR / CDN).
const baseUrl = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** Public data that is the same for everyone (franchise lists): cached for a minute, no cookies sent. */
export const api = createApiClient(baseUrl, {
  fetch: (input, init) => fetch(input, { ...init, next: { revalidate: 60 } } as RequestInit),
});

/**
 * Pages that include the signed-in user's data (progress, Up next): never cached, so one
 * user's progress can't be served to another. Forwards the visitor's sign-in cookie to the API.
 */
export const personalApi = createApiClient(baseUrl, {
  fetch: async (input, init) => {
    const cookie = (await headers()).get("cookie");
    const forwarded = { ...(init?.headers as Record<string, string> | undefined), ...(cookie && { cookie }) };
    return fetch(input, { ...init, headers: forwarded, cache: "no-store" });
  },
});
