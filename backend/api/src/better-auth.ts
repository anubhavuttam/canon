import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { username } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { uuidv7 } from "uuidv7";
import { authAccounts, authSessions, authVerifications, users, type Db } from "@canon/db";
import { emailConfigured, sendEmail } from "./email";

/** Sends the reset link. Default: Resend when RESEND_API_KEY and EMAIL_FROM are set (see email.ts). */
export type SendResetPassword = (args: { email: string; url: string; token: string }) => Promise<void>;

export interface AuthOptions {
  /** Public URL of the website. Better Auth is reached through it at /api/auth (Next.js proxies to the API). */
  baseURL?: string;
  secret?: string;
  google?: { clientId: string; clientSecret: string } | null;
  sendResetPassword?: SendResetPassword;
}

const DEV_SECRET = "canon-dev-only-secret-change-me-in-production-0123456789";

/** True for a URL on this computer (localhost, 127.0.0.1, ::1, *.localhost). */
export function isLocalUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname;
    return host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1" || host === "[::1]";
  } catch {
    return false;
  }
}

/**
 * Development shortcuts (the fixed secret, the x-user-id header) only work when the site runs on
 * localhost and NODE_ENV isn't production. A deploy that forgets NODE_ENV still fails closed.
 */
export function isLocalDevelopment(baseURL: string | undefined): boolean {
  return process.env.NODE_ENV !== "production" && isLocalUrl(baseURL);
}

/** Sign-in settings from env, with `overrides` on top (tests use these). Throws if a real secret is missing. */
export function authConfigFromEnv(overrides: Partial<AuthOptions> = {}): AuthOptions {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
  const config: AuthOptions = {
    baseURL: process.env.BETTER_AUTH_URL ?? process.env.WEB_URL ?? "http://localhost:3000",
    secret: process.env.BETTER_AUTH_SECRET,
    google: GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET ? { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET } : null,
    ...overrides,
  };
  if (!config.secret) {
    if (!isLocalDevelopment(config.baseURL)) {
      throw new Error(`BETTER_AUTH_SECRET must be set (the site runs at ${config.baseURL}, or NODE_ENV is production)`);
    }
    config.secret = DEV_SECRET;
  }
  return config;
}

const USERNAME_RE = /[^a-z0-9_.]/g;

/** A free username from an email or name, for accounts made through Google (they can change it later). */
async function freeUsername(db: Db, seed: string): Promise<string> {
  const base = (seed.toLowerCase().replace(USERNAME_RE, "").replace(/^[._]+|[._]+$/g, "") || "reader").slice(0, 24).padEnd(3, "0");
  for (let n = 0; n < 50; n++) {
    const candidate = n === 0 ? base : `${base}${Math.floor(Math.random() * 10 ** Math.min(2 + Math.floor(n / 10), 6))}`;
    const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.username, candidate)).limit(1);
    if (!taken) return candidate;
  }
  return `${base.slice(0, 18)}${uuidv7().slice(-6)}`;
}

export function createAuth(db: Db, options: AuthOptions) {
  const sendResetPassword: SendResetPassword =
    options.sendResetPassword ??
    (async ({ email, url }) => {
      if (emailConfigured()) {
        await sendEmail({
          to: email,
          subject: "Reset your canon password",
          text: `Someone asked to reset the password for your canon account.\n\nChoose a new password: ${url}\n\nThe link works once, for one hour. If this wasn't you, ignore this email and your password stays the same.`,
        });
      } else if (isLocalDevelopment(options.baseURL)) {
        console.info(`[auth] Password reset for ${email}: ${url}`);
      } else {
        // Never log the link on a hosted site: anyone who can read the logs could take over the account.
        console.error("[auth] Password reset asked for, but no email was sent: set RESEND_API_KEY and EMAIL_FROM");
      }
    });

  return betterAuth({
    baseURL: options.baseURL,
    secret: options.secret,
    trustedOrigins: options.baseURL ? [new URL(options.baseURL).origin] : [],
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { users, authSessions, authAccounts, authVerifications },
    }),
    user: { modelName: "users", fields: { name: "displayName" } },
    session: { modelName: "authSessions" },
    account: { modelName: "authAccounts" },
    verification: { modelName: "authVerifications" },
    advanced: { database: { generateId: () => uuidv7() } },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      // A reset ends every existing session, so someone who stole one is signed out too.
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, url, token }) => sendResetPassword({ email: user.email, url, token }),
    },
    socialProviders: options.google ? { google: options.google } : {},
    plugins: [username({ minUsernameLength: 3, maxUsernameLength: 30 })],
    databaseHooks: {
      user: {
        create: {
          // Every canon user has a username (profiles live at /u/:username). Google sign-ups don't
          // pick one, so derive it from their email.
          before: async (user) => {
            const data = user as typeof user & { username?: string | null; displayUsername?: string | null };
            if (data.username) return { data };
            const picked = await freeUsername(db, data.email.split("@")[0] ?? data.name ?? "");
            return { data: { ...data, username: picked, displayUsername: picked } };
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
