import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { YearCard } from "../../../../../components/YearCard";
import { personalApi } from "../../../../../lib/api";

type Props = { params: Promise<{ username: string; year: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username, year } = await params;
  return { title: `@${username}'s ${year} in stories` };
}

export default async function YearInReviewPage({ params }: Props) {
  const { username, year } = await params;
  const y = Number(year);
  if (!Number.isInteger(y)) notFound();
  const data = await personalApi.yearInReview(username, y);
  if (!data) notFound();
  return (
    <main className="mx-auto flex max-w-[1120px] flex-col items-center gap-6 px-6 pb-16 pt-8">
      <div className="text-center">
        <h1 className="m-0 text-[30px] font-bold tracking-[-0.025em]">{y} year in review</h1>
        <p className="mt-1.5 text-[15px] text-muted">
          Hours for episodes and chapters are estimated from typical lengths. <Link href={`/u/${username}`}>Back to profile</Link>
        </p>
        <nav aria-label="Year" className="mt-3 flex justify-center gap-4 text-sm font-semibold">
          <Link href={`/u/${username}/year/${y - 1}`}>← {y - 1}</Link>
          {y < new Date().getFullYear() && <Link href={`/u/${username}/year/${y + 1}`}>{y + 1} →</Link>}
        </nav>
      </div>
      <YearCard data={data} />
    </main>
  );
}
