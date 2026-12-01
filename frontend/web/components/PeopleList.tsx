import Link from "next/link";
import type { UserSummary } from "@canon/core";
import { FollowUserButton } from "./FollowUserButton";
import { Avatar } from "./ui";

export function PeopleList({ people, meId }: { people: (UserSummary & { followedByMe?: boolean })[]; meId: string | null }) {
  if (!people.length) return <p className="text-muted">Nobody here yet.</p>;
  return (
    <ul className="flex flex-col">
      {people.map((p) => (
        <li key={p.id} className="flex items-center gap-3.5 border-b border-line py-3">
          <Avatar user={p} />
          <div className="min-w-0 flex-1">
            <Link href={`/u/${p.username}`} className="text-[15px] font-semibold no-underline">
              {p.displayName ?? p.username}
            </Link>
            <div className="text-[13px] text-muted">@{p.username}</div>
          </div>
          {meId && meId !== p.id && <FollowUserButton username={p.username} following={Boolean(p.followedByMe)} />}
        </li>
      ))}
    </ul>
  );
}
