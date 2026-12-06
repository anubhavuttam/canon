import * as Sentry from "@sentry/nextjs";
import { errorDataCollection, scrubErrorEvent } from "@canon/core";

// Server errors (server components, route handlers, server actions) go to the same Sentry project as the
// browser's, when NEXT_PUBLIC_SENTRY_DSN is set. Errors only, scrubbed (spec 11.10).
export function register() {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    release: process.env.VERCEL_GIT_COMMIT_SHA,
    dataCollection: errorDataCollection(),
    beforeSend: (event) => scrubErrorEvent(event),
  });
}

export const onRequestError = Sentry.captureRequestError;
