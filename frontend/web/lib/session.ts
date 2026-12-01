import { redirect } from "next/navigation";
import { ApiError, type MeDto } from "@canon/core";
import { personalApi } from "./api";

/** The signed-in user, or null when signed out. Throws if the API itself can't be reached. */
export async function getMe(): Promise<MeDto | null> {
  try {
    return await personalApi.me();
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  }
}

/** For pages that only make sense signed in: sends signed-out visitors to sign in, then back here. */
export async function requireMe(path: string): Promise<MeDto> {
  const me = await getMe();
  if (!me) redirect(`/sign-in?next=${encodeURIComponent(path)}`);
  return me;
}
