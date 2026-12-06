// Removes personal data from error reports before they leave the app (spec 11.10).
// Sentry calls this as `beforeSend` on the website, the API and the Android app. It knows nothing
// about Sentry's types: it walks whatever object it is given and returns a cleaned copy.

/** Fields whose values are never sent: who someone is, and what they wrote. */
const DROPPED_KEYS = new Set([
  "email",
  "username",
  "displayname",
  "display_name",
  "displayusername",
  "review",
  "comment",
  "comments",
  "body",
  "note",
  "bio",
  "text",
  "password",
  "currentpassword",
  "newpassword",
  "cookie",
  "cookies",
  "authorization",
  "set-cookie",
  "x-internal-key",
  "ip_address",
  "x-forwarded-for",
  "x-visitor-ip",
  "x-real-ip",
]);

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Profile URLs carry usernames: /u/alice, /users/alice/entries.
const PROFILE_PATH = /(\/(?:u|users)\/)[^/?#\s"']+/g;

function scrubString(value: string): string {
  return value.replace(EMAIL, "[email]").replace(PROFILE_PATH, "$1[user]");
}

function scrubValue(value: unknown, depth: number): unknown {
  if (typeof value === "string") return scrubString(value);
  if (value === null || typeof value !== "object" || depth > 12) return value;
  if (Array.isArray(value)) return value.map((v) => scrubValue(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    if (DROPPED_KEYS.has(key.toLowerCase())) continue;
    out[key] = scrubValue(v, depth + 1);
  }
  return out;
}

/**
 * A copy of an error event with emails, names, usernames, review and comment text, cookies and
 * addresses removed. The user is kept only as an opaque ID, the request body is dropped, and
 * emails and profile usernames inside any text (messages, URLs, breadcrumbs) are masked.
 */
export function scrubErrorEvent<T extends object>(event: T): T {
  const copy = scrubValue(event, 0) as Record<string, unknown>;
  const user = (event as { user?: { id?: unknown } }).user;
  if (user) {
    if (typeof user.id === "string" || typeof user.id === "number") copy.user = { id: user.id };
    else delete copy.user;
  }
  const request = copy.request as Record<string, unknown> | undefined;
  if (request) {
    delete request.data;
    delete request.query_string;
  }
  return copy as T;
}

/**
 * What the Sentry SDKs may collect in the first place (Sentry's `dataCollection` option): no user
 * details, cookies, bodies, query strings or local variables, and only harmless headers.
 * scrubErrorEvent still runs on every event as a second lock.
 */
export function errorDataCollection() {
  return {
    userInfo: false,
    cookies: false,
    httpHeaders: { request: { allow: ["user-agent", "content-type", "accept-language"] }, response: false },
    httpBodies: [] as never[],
    urlQueryParams: false,
    databaseQueryData: false,
    stackFrameVariables: false,
  };
}
