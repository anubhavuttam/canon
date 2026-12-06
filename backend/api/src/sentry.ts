import * as Sentry from "@sentry/node";
import type { FastifyError, FastifyRequest } from "fastify";
import { errorDataCollection, scrubErrorEvent } from "@canon/core";

/**
 * Starts error reporting when SENTRY_DSN is set, and returns the hook buildApp calls for each 5xx.
 * Without a DSN it does nothing, so local runs, tests and CI never report.
 * Errors only: no tracing, no profiling, and personal data is scrubbed before sending (spec 11.10).
 */
export function initSentry(dsn = process.env.SENTRY_DSN): ((error: FastifyError, request: FastifyRequest) => Promise<void>) | undefined {
  if (!dsn) return undefined;
  Sentry.init({
    dsn,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "development",
    release: process.env.VERCEL_GIT_COMMIT_SHA,
    dataCollection: errorDataCollection(),
    defaultIntegrations: Sentry.getDefaultIntegrationsWithoutPerformance(),
    // esbuild bundles the API (build.mjs), so there are no modules left for the runtime hooks to patch.
    enableRuntimeChannelInjection: false,
    beforeSend: (event) => scrubErrorEvent(event),
  });

  return async (error, request) => {
    Sentry.withScope((scope) => {
      scope.setTag("route", request.routeOptions.url ?? "unmatched");
      scope.setTag("method", request.method);
      if (request.userId) scope.setUser({ id: request.userId });
      Sentry.captureException(error);
    });
    // Vercel may freeze the function once the response is sent, so the event goes out first.
    await Sentry.flush(2000);
  };
}
