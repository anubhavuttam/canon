import type { Metadata } from "next";
import { AuthPage } from "../../lib/auth-pages";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

type Props = { searchParams: Promise<{ next?: string }> };

export default async function Page({ searchParams }: Props) {
  const { next } = await searchParams;
  return <AuthPage mode="reset" next={next} />;
}
