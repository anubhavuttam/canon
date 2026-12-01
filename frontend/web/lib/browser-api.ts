"use client";

import { createApiClient } from "@canon/core";

/**
 * Used by client components (logging, follow, settings, editor tools) straight from the browser.
 * Same-origin /api (proxied to the API by next.config.ts), so the sign-in cookie goes along.
 */
export const browserApi = createApiClient("/api");
