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
      <DeleteAccount me={{ username: me.username, hasPassword: me.hasPassword }} />
    </main>
  );
}
