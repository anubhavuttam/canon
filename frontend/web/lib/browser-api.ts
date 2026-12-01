"use client";

import { createApiClient } from "@canon/core";

/** Used by client components (logging, follow, settings, editor tools) straight from the browser. */
export const browserApi = createApiClient(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000");
