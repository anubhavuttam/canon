import type { Metadata } from "next";
import { DeleteAccount } from "../../components/DeleteAccount";
import { SettingsForm } from "../../components/SettingsForm";
import { personalApi } from "../../lib/api";
import { requireMe } from "../../lib/session";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default async function SettingsPage() {
  const me = await requireMe("/settings");
  const logged = await personalApi.loggedWorks(me.username).catch(() => []);
  return (
    <main className="mx-auto max-w-[720px] px-6 pb-16 pt-10">
      <h1 className="mb-8 mt-0 text-[30px] font-bold tracking-[-0.025em]">Settings</h1>
      <SettingsForm me={me} logged={logged.map((l) => l.work)} />
      <section aria-labelledby="h-data" className="mt-12 flex flex-col gap-3 border-t border-line pt-8">
        <h2 id="h-data" className="m-0 text-xl font-bold">
          Your data
        </h2>
        <p className="m-0 text-sm text-muted">
          Download a copy of everything stored about your account as a JSON file: your profile and settings, every entry and diary log with its
          review, your lists, favourites, follows, likes and comments.
        </p>
        {/* A plain link: the API sends the file with its name, and the sign-in cookie goes along (same site). */}
        <a
          href="/api/me/export"
          download
          className="flex h-11 w-fit items-center rounded-full bg-ink/[.06] px-[18px] text-sm font-semibold no-underline hover:bg-ink/[.1]"
        >
          Download your data
        </a>
      </section>
      <DeleteAccount me={{ username: me.username, hasPassword: me.hasPassword }} />
    </main>
  );
}
