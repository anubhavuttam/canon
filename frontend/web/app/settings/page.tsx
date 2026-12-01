import type { Metadata } from "next";
import { SettingsForm } from "../../components/SettingsForm";
import { personalApi } from "../../lib/api";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default async function SettingsPage() {
  const me = await personalApi.me().catch(() => null);
  if (!me) return <main className="mx-auto max-w-[720px] px-6 py-10 text-muted">Sign in to change your settings.</main>;
  const logged = await personalApi.loggedWorks(me.username).catch(() => []);
  return (
    <main className="mx-auto max-w-[720px] px-6 pb-16 pt-10">
      <h1 className="mb-8 mt-0 text-[30px] font-bold tracking-[-0.4px]">Settings</h1>
      <SettingsForm me={me} logged={logged.map((l) => l.work)} />
    </main>
  );
}
