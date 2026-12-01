import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RELATION_LABELS } from "@canon/core";
import { LogDialog } from "../../../components/LogDialog";
import { personalApi } from "../../../lib/api";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const work = await personalApi.getWork(slug).catch(() => null);
  return { title: work ? `Log ${work.title}` : "Log something", robots: { index: false } };
}

export default async function LogWorkPage({ params }: Props) {
  const { slug } = await params;
  const [work, me] = await Promise.all([personalApi.getWork(slug), personalApi.me().catch(() => null)]);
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
    />
  );
}
