"use client";

import { createAuthClient } from "better-auth/react";
import { usernameClient } from "better-auth/client/plugins";

/** Better Auth in the browser. Talks to /api/auth on this site, which Next.js passes to the API. */
export const authClient = createAuthClient({ plugins: [usernameClient()] });
