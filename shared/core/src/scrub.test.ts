import { describe, expect, it } from "vitest";
import { scrubErrorEvent } from "./scrub";

// Criterion 15: no error event contains an email, a name or review text.
describe("scrubErrorEvent", () => {
  const sample = {
    event_id: "abc123",
    message: "Duplicate key: mara@example.com already exists",
    user: { id: "user-1", email: "mara@example.com", username: "mara_reads", name: "Mara Lopez", ip_address: "203.0.113.9" },
    request: {
      url: "https://canon-franchises.vercel.app/u/mara_reads/diary?year=2026",
      method: "PUT",
      headers: { cookie: "better-auth.session_token=secret", authorization: "Bearer x", "user-agent": "Firefox", "x-forwarded-for": "203.0.113.9" },
      cookies: { session: "secret" },
      data: { review: "Episode 3 still wrecks me.", rating: 90 },
      query_string: "q=mara",
    },
    exception: {
      values: [{ type: "Error", value: "Can't save the review for ivy@example.org", stacktrace: { frames: [{ function: "saveEntry", filename: "entries.ts" }] } }],
    },
    breadcrumbs: [
      { category: "fetch", data: { url: "/api/users/ivy_k/entries", body: "{\"text\":\"Hi\"}" } },
      { category: "ui.input", message: "typed into Comment", data: { comment: "Bill and Frank deserve their own show." } },
    ],
    contexts: { os: { name: "Android" }, browser: { name: "Chrome" } },
    extra: { displayName: "Mara", note: "spoilers", workSlug: "the-last-of-us" },
  };

  const out = scrubErrorEvent(sample);
  const text = JSON.stringify(out);

  it("removes emails, names, usernames, review and comment text, cookies and addresses", () => {
    for (const secret of ["mara@example.com", "ivy@example.org", "mara_reads", "ivy_k", "Mara Lopez", "Episode 3", "Bill and Frank", "secret", "Bearer", "203.0.113.9", "spoilers", "\"Mara\""]) {
      expect(text, secret).not.toContain(secret);
    }
  });

  it("keeps what's needed to debug: the user ID, the error, the stack, the route and the platform", () => {
    expect(out.user).toEqual({ id: "user-1" });
    expect(out.exception.values[0]!.type).toBe("Error");
    expect(out.exception.values[0]!.value).toBe("Can't save the review for [email]");
    expect(out.exception.values[0]!.stacktrace.frames[0]).toEqual({ function: "saveEntry", filename: "entries.ts" });
    expect(out.request.url).toBe("https://canon-franchises.vercel.app/u/[user]/diary?year=2026");
    expect(out.request.method).toBe("PUT");
    expect(out.request.headers).toEqual({ "user-agent": "Firefox" });
    expect(out.contexts).toEqual({ os: { name: "Android" }, browser: { name: "Chrome" } });
    expect(out.extra).toEqual({ workSlug: "the-last-of-us" });
  });

  it("doesn't change the event it was given", () => {
    expect(sample.user.email).toBe("mara@example.com");
    expect(sample.request.data.review).toBe("Episode 3 still wrecks me.");
  });
});
