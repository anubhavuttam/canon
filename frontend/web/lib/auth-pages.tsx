import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthForm } from "../components/AuthForm";
import { safeNext } from "./safe-next";
import { getMe } from "./session";

const baseUrl = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** Whether the API has Google sign-in configured (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET). */
async function googleEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${baseUrl}/auth-providers`, { next: { revalidate: 300 } } as RequestInit);
    return res.ok && Boolean(((await res.json()) as { google?: boolean }).google);
  } catch {
    return false;
  }
}

type Mode = "sign-in" | "sign-up" | "forgot" | "reset";

/** Shared page body for the four auth screens. Signed-in visitors skip sign-in and sign-up. */
export async function AuthPage({ mode, next }: { mode: Mode; next?: string }) {
  if (mode === "sign-in" || mode === "sign-up") {
    const me = await getMe().catch(() => null);
    if (me) redirect(safeNext(next));
  }
  const google = mode === "sign-in" || mode === "sign-up" ? await googleEnabled() : false;
  return (
    <Suspense>
      <AuthForm mode={mode} google={google} />
    </Suspense>
  );
}
