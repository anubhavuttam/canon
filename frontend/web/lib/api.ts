import { headers } from "next/headers";
import { createApiClient } from "@canon/core";

// Server components call the API directly. On Vercel, API_URL is the private address of the API
// service (vercel.json); it may end in a slash, and the paths below start with one.
export const apiBaseUrl = (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/+$/, "");

/** Proves to the API that a call comes from this server, not a visitor, so its rate limit can tell them apart. */
const internalKey: Record<string, string> = process.env.INTERNAL_API_KEY ? { "x-internal-key": process.env.INTERNAL_API_KEY } : {};

/**
 * Gives up on an API call after this long. Without it a stuck API holds the page until the host kills
 * the whole render (60 s on Vercel); with it the page shows its "can't reach the API" state instead.
 * Long enough for the API to start up cold and query the database. Server calls only read.
 */
const API_TIMEOUT_MS = 10_000;

/** Public data that is the same for everyone (franchise lists): cached for a minute, no cookies sent. */
export const api = createApiClient(apiBaseUrl, {
  fetch: (input, init) =>
    fetch(input, {
      ...init,
      headers: { ...(init?.headers as Record<string, string> | undefined), ...internalKey },
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
      next: { revalidate: 60 },
    } as RequestInit),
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
      // Vercel may replace x-forwarded-for on calls between its services, so name the visitor separately too.
      ...(visitor && { "x-forwarded-for": visitor, "x-visitor-ip": visitor.split(",")[0]?.trim() ?? "" }),
      ...internalKey,
    };
    return fetch(input, { ...init, headers: forwarded, cache: "no-store", signal: AbortSignal.timeout(API_TIMEOUT_MS) });
  },
});
