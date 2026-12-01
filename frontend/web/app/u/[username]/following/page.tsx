import Link from "next/link";
import { notFound } from "next/navigation";
import { PeopleList } from "../../../../components/PeopleList";
import { personalApi } from "../../../../lib/api";
import { getMe } from "../../../../lib/session";

type Props = { params: Promise<{ username: string }> };

export const metadata = { title: "Following" };

export default async function FollowingPage({ params }: Props) {
  const { username } = await params;
  const [profile, people, me] = await Promise.all([
    personalApi.profile(username),
    personalApi.following(username).catch(() => []),
    getMe().catch(() => null),
  ]);
  if (!profile) notFound();
  return (
    <main className="mx-auto max-w-[720px] px-6 pb-16 pt-8">
      <p className="m-0 text-sm text-muted">
        <Link href={`/u/${username}`}>@{username}</Link>
      </p>
      <nav aria-label="Network" className="mb-4 mt-2 flex gap-6 border-b border-line">
        <Link href={`/u/${username}/followers`} className="py-3 text-[15px] font-medium text-muted no-underline">
          {profile.counts.followers} followers
        </Link>
        <span aria-current="page" className="border-b-2 border-ink py-3 text-[15px] font-bold">
          {profile.counts.following} following
        </span>
      </nav>
      <PeopleList people={people} meId={me?.id ?? null} />
    </main>
  );
}
