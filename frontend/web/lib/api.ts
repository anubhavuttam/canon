import { headers } from "next/headers";
import { createApiClient } from "@canon/core";

// Server components call the API directly. On Vercel, API_URL is the private address of the API
// service (vercel.json); it may end in a slash, and the paths below start with one.
export const apiBaseUrl = (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/+$/, "");

/** Public data that is the same for everyone (franchise lists): cached for a minute, no cookies sent. */
export const api = createApiClient(apiBaseUrl, {
  fetch: (input, init) => fetch(input, { ...init, next: { revalidate: 60 } } as RequestInit),
});

/**
 * Pages that include the signed-in user's data (progress, Up next): never cached, so one
 * user's progress can't be served to another. Forwards the visitor's sign-in cookie to the API, and
 * their address, so the API's rate limit counts each visitor instead of the whole website as one.
 */
export const personalApi = createApiClient(apiBaseUrl, {
  fetch: async (input, init) => {
    const incoming = await headers();
    const cookie = incoming.get("cookie");
    const visitor = incoming.get("x-forwarded-for");
    const forwarded = {
      ...(init?.headers as Record<string, string> | undefined),
      ...(cookie && { cookie }),
      ...(visitor && { "x-forwarded-for": visitor }),
    };
    return fetch(input, { ...init, headers: forwarded, cache: "no-store" });
  },
});
