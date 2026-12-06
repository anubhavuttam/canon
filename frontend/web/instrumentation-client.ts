import * as Sentry from "@sentry/nextjs";
import { errorDataCollection, scrubErrorEvent } from "@canon/core";

// Browser errors go to Sentry when NEXT_PUBLIC_SENTRY_DSN is set at build time (Vercel, Production only).
// Errors only: no tracing and no session replay, and personal data is scrubbed (spec 11.10).
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
    dataCollection: errorDataCollection(),
    beforeSend: (event) => scrubErrorEvent(event),
  });
}
