import type { Metadata } from "next";
import { LogPicker } from "../../components/LogPicker";
import { personalApi } from "../../lib/api";
import { requireMe } from "../../lib/session";

export const metadata: Metadata = { title: "Log something" };

export default async function LogPage() {
  await requireMe("/log");
  const upNext = await personalApi.upNext().catch(() => []);
  const suggestions = upNext.flatMap((c) => (c.next ? [c.next.work] : []));
  return (
    <main className="mx-auto max-w-[1120px] px-6 pb-16 pt-8">
      <h1 className="mb-6 mt-0 text-[30px] font-bold tracking-[-0.025em]">Log something</h1>
      <LogPicker suggestions={suggestions} />
    </main>
  );
}
