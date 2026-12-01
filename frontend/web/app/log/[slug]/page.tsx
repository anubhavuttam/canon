import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RELATION_LABELS } from "@canon/core";
import { LogDialog } from "../../../components/LogDialog";
import { loadWork } from "../../../lib/loaders";
import { getMe } from "../../../lib/session";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const work = await loadWork(slug).catch(() => null);
  return { title: work ? `Log ${work.title}` : "Log something", robots: { index: false } };
}

export default async function LogWorkPage({ params }: Props) {
  const { slug } = await params;
  const [work, me] = await Promise.all([loadWork(slug), getMe().catch(() => null)]);
  if (!work) notFound();
  const franchise = work.franchises[0] ?? null;
  const rel = work.relations.find((r) => r.fromWorkId === work.id);
  const relation = rel ? `${RELATION_LABELS[rel.kind]} ${rel.otherWork.title}.` : null;

  return (
    <LogDialog
      work={work}
      franchise={franchise}
      relation={relation}
      entry={work.myEntry}
      ratingScale={me?.ratingScale ?? "stars5"}
      closeHref={franchise ? `/franchise/${franchise.slug}` : "/log"}
      signInHref={me ? null : `/sign-in?next=${encodeURIComponent(`/log/${slug}`)}`}
    />
  );
}
