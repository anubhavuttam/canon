import { ApiError } from "@canon/core";

/** Status texts and the API client's generic "PUT /path failed: 500": nothing a person can act on. */
const GENERIC = /^(Bad Request|Unauthorized|Forbidden|Not Found|Conflict|Too Many Requests|Internal Server Error)$|failed: \d+$/;

/**
 * A message people can act on, from whatever a failed request threw. Keeps the API's own
 * explanations ("Pick four different works") and replaces status codes and network errors.
 */
export function errorMessage(e: unknown, fallback: string): string {
  if (e instanceof ApiError) {
    if (e.status === 401) return "You've been signed out. Sign in again, then try once more.";
    if (e.status === 403) return "You don't have permission to do that.";
    if (e.status === 429) return "That's a lot of requests at once. Wait a minute, then try again.";
    if (e.status >= 500 || GENERIC.test(e.message)) return fallback;
    return e.message;
  }
  // fetch() rejects with a TypeError when the request never reaches the server.
  if (e instanceof TypeError) return "Can't reach canon right now. Check your connection and try again.";
  return fallback;
}
