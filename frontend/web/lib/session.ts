import { redirect } from "next/navigation";
import { cache } from "react";
import { ApiError, type MeDto } from "@canon/core";
import { headers } from "next/headers";
import { hasSessionCookie, personalApi } from "./api";

/**
 * The signed-in user, or null when signed out. Throws if the API itself can't be reached.
 * Cached per request: the layout and the page both ask, and each ask is a session lookup.
 */
export const getMe = cache(async (): Promise<MeDto | null> => {
  // No session cookie: signed out, without a trip to the API.
  if (!hasSessionCookie((await headers()).get("cookie"))) return null;
  try {
    return await personalApi.me();
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  }
});

/** For pages that only make sense signed in: sends signed-out visitors to sign in, then back here. */
export async function requireMe(path: string): Promise<MeDto> {
  const me = await getMe();
  if (!me) redirect(`/sign-in?next=${encodeURIComponent(path)}`);
  return me;
}
