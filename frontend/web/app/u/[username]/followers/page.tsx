import Link from "next/link";
import { notFound } from "next/navigation";
import { PeopleList } from "../../../../components/PeopleList";
import { personalApi } from "../../../../lib/api";
import { getMe } from "../../../../lib/session";

type Props = { params: Promise<{ username: string }> };

export const metadata = { title: "Followers" };

export default async function FollowersPage({ params }: Props) {
  const { username } = await params;
  const [profile, people, me] = await Promise.all([
    personalApi.profile(username),
    personalApi.followers(username).catch(() => []),
    getMe().catch(() => null),
  ]);
  if (!profile) notFound();
  return (
    <main className="mx-auto max-w-[720px] px-6 pb-16 pt-8">
      <p className="m-0 text-sm text-muted">
        <Link href={`/u/${username}`}>@{username}</Link>
      </p>
      <nav aria-label="Network" className="mb-5 mt-3 flex w-fit rounded-full bg-ink/[.06] p-1">
        <span aria-current="page" className="flex h-10 items-center rounded-full bg-ink px-[18px] text-sm font-semibold text-paper">
          {profile.counts.followers} followers
        </span>
        <Link href={`/u/${username}/following`} className="flex h-10 items-center rounded-full px-[18px] text-sm font-semibold no-underline">
          {profile.counts.following} following
        </Link>
      </nav>
      <PeopleList people={people} meId={me?.id ?? null} />
    </main>
  );
}
