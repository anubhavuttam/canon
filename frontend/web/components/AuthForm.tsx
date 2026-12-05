"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { authClient } from "../lib/auth-client";
import { safeNext } from "../lib/safe-next";

type Mode = "sign-in" | "sign-up" | "forgot" | "reset";

const input = "w-full rounded-xl border border-edge bg-paper px-3.5 py-3 text-[15px] outline-none hover:border-muted focus:border-ink focus:ring-1 focus:ring-ink";
const label = "flex flex-col gap-1.5 text-sm font-semibold";
const primary =
  "h-12 w-full rounded-xl bg-accent text-[15px] font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-60 disabled:hover:bg-accent";

const TITLES: Record<Mode, string> = {
  "sign-in": "Welcome back",
  "sign-up": "Join canon",
  forgot: "Reset your password",
  reset: "Choose a new password",
};

const SUBTITLES: Record<Mode, string> = {
  "sign-in": "Pick up where you left off in every franchise.",
  "sign-up": "Log games, shows, films, anime, manga, comics and books in one place.",
  forgot: "We'll email you a link to set a new one.",
  reset: "At least 8 characters.",
};

function Card({ mode, children }: { mode: Mode; children: ReactNode }) {
  return (
    <main className="mx-auto flex max-w-[440px] flex-col px-6 pb-16 pt-12">
      <h1 className="m-0 text-[30px] font-bold tracking-[-0.025em]">{TITLES[mode]}</h1>
      <p className="mb-7 mt-2 text-muted">{SUBTITLES[mode]}</p>
      {children}
    </main>
  );
}

function GoogleButton({ next }: { next: string }) {
  return (
    <>
      <button
        type="button"
        onClick={() => void authClient.signIn.social({ provider: "google", callbackURL: next })}
        className="flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-ink/[.06] text-[15px] font-semibold hover:bg-ink/[.1]"
      >
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        Continue with Google
      </button>
      <div className="my-6 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" />
        or
        <span className="h-px flex-1 bg-line" />
      </div>
    </>
  );
}

export function AuthForm({ mode, google = false }: { mode: Mode; google?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const token = params.get("token");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(params.get("error") ? "That link didn't work. Ask for a new one." : null);
  const [done, setDone] = useState(false);
  const [form, setForm] = useState({ name: "", username: "", email: "", login: "", password: "" });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const withNext = (path: string) => (next === "/" ? path : `${path}?next=${encodeURIComponent(next)}`);

  const finish = () => {
    router.push(next);
    router.refresh();
  };

  const run = async () => {
    const fail = (message?: string) => setError(message || "Something went wrong. Try again.");
    if (mode === "sign-up") {
      const { error } = await authClient.signUp.email({
        name: form.name.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      return error ? fail(error.message) : finish();
    }
    if (mode === "sign-in") {
      const login = form.login.trim();
      const { error } = login.includes("@")
        ? await authClient.signIn.email({ email: login, password: form.password })
        : await authClient.signIn.username({ username: login, password: form.password });
      return error ? fail(error.status === 401 ? "That email or username and password don't match." : error.message) : finish();
    }
    if (mode === "forgot") {
      const { error } = await authClient.requestPasswordReset({
        email: form.email.trim(),
        // Better Auth adds ?token= to this URL and keeps ?next=, so the person ends up back where they started.
        redirectTo: `${window.location.origin}${withNext("/reset-password")}`,
      });
      return error ? fail(error.message) : setDone(true);
    }
    if (!token) return fail("This reset link is missing its token. Ask for a new one.");
    const { error } = await authClient.resetPassword({ token, newPassword: form.password });
    return error ? fail(error.message) : setDone(true);
  };

  const submit = () => {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      try {
        await run();
      } catch {
        // Better Auth reports server errors in `error`; a throw means the request never got through.
        setError("Can't reach canon right now. Check your connection and try again.");
      }
    });
  };

  if (done && mode === "forgot") {
    return (
      <Card mode={mode}>
        <p className="rounded-2xl border border-line bg-soft p-5 text-[15px]">
          If an account uses <strong>{form.email.trim()}</strong>, a reset link is on its way. It works for one hour.
        </p>
        <Link href={withNext("/sign-in")} className="mt-6 text-sm font-semibold">Back to sign in</Link>
      </Card>
    );
  }
  if (done && mode === "reset") {
    return (
      <Card mode={mode}>
        <p className="rounded-2xl border border-line bg-soft p-5 text-[15px]">Your password is changed. Sign in with the new one.</p>
        <Link href={withNext("/sign-in")} className={`${primary} mt-6 grid place-items-center no-underline hover:text-on-accent`}>Sign in</Link>
      </Card>
    );
  }

  return (
    <Card mode={mode}>
      {google && (mode === "sign-in" || mode === "sign-up") && <GoogleButton next={next} />}
      <form
        className={`flex flex-col gap-4 ${pending ? "opacity-70" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {mode === "sign-up" && (
          <>
            <label className={label}>
              Name
              <input className={input} required maxLength={80} autoComplete="name" value={form.name} onChange={set("name")} />
            </label>
            <label className={label}>
              Username
              <input
                className={input}
                required
                minLength={3}
                maxLength={30}
                pattern="[A-Za-z0-9_.]+"
                title="Letters, numbers, dots and underscores"
                autoComplete="username"
                value={form.username}
                onChange={set("username")}
              />
              <span className="text-xs font-normal text-muted">Your profile: canon/u/{form.username.trim().toLowerCase() || "username"}</span>
            </label>
          </>
        )}
        {(mode === "sign-up" || mode === "forgot") && (
          <label className={label}>
            Email
            <input className={input} type="email" required autoComplete="email" value={form.email} onChange={set("email")} />
          </label>
        )}
        {mode === "sign-in" && (
          <label className={label}>
            Email or username
            <input className={input} required autoComplete="username" value={form.login} onChange={set("login")} />
          </label>
        )}
        {mode !== "forgot" && (
          <label className={label}>
            <span className="flex items-baseline justify-between">
              {mode === "reset" ? "New password" : "Password"}
              {mode === "sign-in" && (
                <Link href={withNext("/forgot-password")} className="text-xs font-semibold">Forgot password?</Link>
              )}
            </span>
            <input
              className={input}
              type="password"
              required
              minLength={8}
              autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
              value={form.password}
              onChange={set("password")}
            />
          </label>
        )}

        {error && (
          <p role="alert" className="m-0 rounded-xl bg-accent/10 px-3.5 py-3 text-sm text-accent-fg">
            {error}
          </p>
        )}

        <button type="submit" disabled={pending} className={`${primary} mt-2`}>
          {{ "sign-in": "Sign in", "sign-up": "Create account", forgot: "Email me a link", reset: "Save new password" }[mode]}
        </button>
      </form>

      <p className="mt-6 text-sm text-muted">
        {mode === "sign-in" && (
          <>New to canon? <Link href={withNext("/sign-up")} className="font-semibold">Create an account</Link></>
        )}
        {mode === "sign-up" && (
          <>Already have an account? <Link href={withNext("/sign-in")} className="font-semibold">Sign in</Link></>
        )}
        {(mode === "forgot" || mode === "reset") && <Link href={withNext("/sign-in")} className="font-semibold">Back to sign in</Link>}
      </p>
    </Card>
  );
}
