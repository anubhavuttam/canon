import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  MEDIA_LABELS,
  RELATION_LABELS,
  describeProgress,
  describeUnits,
  scoreOnScale,
  starAverage,
  statusLabel,
  type RelationKind,
  type UserEntryDto,
  type WorkDetail,
} from "@canon/core";
import { ShareButton } from "../../../components/FranchiseActions";
import { LogDialog } from "../../../components/LogDialog";
import { MediumNav } from "../../../components/MediumNav";
import { SpoilerText } from "../../../components/SpoilerText";
import { ArtTile, Avatar, Icon, ICONS } from "../../../components/ui";
import { withParams } from "../../../lib/franchise";
import { loadWork } from "../../../lib/loaders";
import { getMe } from "../../../lib/session";

type Search = { log?: string; reviews?: string };
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Search> };

/** How a relation reads from the other side: "The Last of Us Part I" is a remake of this work. */
const INCOMING: Record<RelationKind, string> = {
  adaptation: "Adapted as",
  sequel: "Followed by",
  prequel: "Preceded by",
  spin_off: "Spun off into",
  side_story: "Side story:",
  remake: "Remade as",
  alternative: "Another version:",
};

const reviewsOpt = (sp: Search) => (sp.reviews === "all" ? "all" : undefined);

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const work = await loadWork(slug, reviewsOpt(sp)).catch(() => null);
  if (!work) return { title: "Work" };
  return {
    title: work.releaseYear ? `${work.title} (${work.releaseYear})` : work.title,
    description: work.synopsis ?? `${work.title}: ratings, reviews and where it fits on Canon.`,
  };
}

function entryLine(work: WorkDetail, entry: UserEntryDto): string {
  const label = entry.fullCompletion ? "100% complete" : statusLabel(entry.status, work.type);
  const partial = entry.status !== "completed" && entry.progress > 0 ? describeProgress(work.progressUnit, entry.progress, work.totalUnits) : "";
  return [label, partial].filter(Boolean).join(" · ");
}

export default async function WorkPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const [work, me] = await Promise.all([loadWork(slug, reviewsOpt(sp)), getMe().catch(() => null)]);
  if (!work) notFound();

  const here = `/work/${work.slug}`;
  const current: Search = { reviews: sp.reviews };
  const logHref = withParams(here, current, { log: "1" });
  const entry = work.myEntry;
  const ratingScale = me?.ratingScale ?? "stars5";
  const franchise = work.franchises[0] ?? null;
  const outgoing = work.relations.find((r) => r.fromWorkId === work.id);
  const relation = outgoing ? `${RELATION_LABELS[outgoing.kind]} ${outgoing.otherWork.title}.` : null;

  return (
    <>
      <MediumNav label="Mediums" href={(m) => (m ? `/?medium=${m}` : "/")} />
      <main id="top" className="mx-auto max-w-[1120px] px-6 pb-16 pt-7">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="m-0 text-[30px] font-bold tracking-[-0.025em]">{work.title}</h1>
            <p className="mt-1.5 text-sm text-muted">
              {[MEDIA_LABELS[work.type], work.releaseYear, describeUnits(work.progressUnit, work.totalUnits)].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="flex gap-2">
            <ShareButton title={work.title} />
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-start gap-16">
          <div className="flex min-w-0 flex-[999_1_560px] flex-wrap gap-8">
            <ArtTile work={work} titleSize={18} className="aspect-[2/3] w-full max-w-[260px] flex-[1_1_220px]" sizes="260px" priority />
            <div className="flex min-w-0 flex-[999_1_280px] flex-col gap-5">
              {work.synopsis && <p className="m-0 text-base leading-relaxed">{work.synopsis}</p>}
              {work.franchises.map((f) => (
                <Link
                  key={f.slug}
                  href={`/franchise/${f.slug}`}
                  className="flex max-w-[360px] items-center justify-between gap-2 rounded-2xl bg-ink/[.05] px-4 py-3 no-underline hover:bg-ink/[.08]"
                >
                  <span>
                    <span className="block text-xs text-muted">Part of</span>
                    <span className="block text-sm font-semibold">{f.name}</span>
                  </span>
                  <Icon d={ICONS.chevron} size={16} strokeWidth={2.5} className="text-muted" />
                </Link>
              ))}
              {work.relations.length > 0 && (
                <div>
                  <h2 className="mb-2 mt-0 text-base font-semibold">Related</h2>
                  {work.relations.map((r) => {
                    const mine = r.fromWorkId === work.id;
                    return (
                      <p key={`${r.fromWorkId}-${r.kind}-${r.toWorkId}`} className="mb-1.5 mt-0 text-sm">
                        <span className="text-muted">{mine ? RELATION_LABELS[r.kind] : INCOMING[r.kind]}</span>{" "}
                        <Link href={`/work/${r.otherWork.slug}`}>{r.otherWork.title}</Link>{" "}
                        <span className="text-muted">
                          · {[MEDIA_LABELS[r.otherWork.type], r.otherWork.releaseYear].filter(Boolean).join(", ")}
                        </span>
                      </p>
                    );
                  })}
                </div>
              )}
              {work.altTitles.length > 0 && (
                <div>
                  <h2 className="mb-2 mt-0 text-base font-semibold">Also known as</h2>
                  {work.altTitles.map((t) => (
                    <p key={`${t.language}-${t.title}`} lang={t.language ?? undefined} className="mb-1.5 mt-0 text-sm">
                      {t.title}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>

          <aside aria-label="Your log" className="flex-[1_1_320px] rounded-2xl border border-line bg-surface p-6 shadow-[var(--elev-card)]">
            <div className="flex items-baseline justify-between">
              <div>
                <span className="text-[22px] font-bold">{starAverage(work.averageRating)}</span>
                <span className="text-[15px] text-muted">
                  {" "}
                  · {work.ratingCount === 1 ? "1 rating" : `${work.ratingCount} ratings`}
                </span>
              </div>
            </div>
            {entry ? (
              <div className="mt-5 rounded-2xl bg-soft">
                <div className="border-b border-line px-4 py-3">
                  <div className="text-xs font-bold">Your log</div>
                  <div className="mt-0.5 text-sm">{entryLine(work, entry)}</div>
                </div>
                <div className="px-4 py-3">
                  <div className="text-xs font-bold">Your rating</div>
                  <div className="mt-0.5 text-sm">{entry.rating != null ? scoreOnScale(entry.rating, ratingScale) : "Not rated"}</div>
                </div>
              </div>
            ) : (
              <p className="mt-5 rounded-2xl bg-soft p-4 text-sm">{me ? "You haven't logged this yet." : "Sign in to log this and rate it."}</p>
            )}
            <Link
              href={logHref}
              scroll={false}
              className="mt-4 flex h-12 w-full items-center justify-center rounded-full bg-accent text-[15px] font-semibold text-on-accent no-underline hover:text-on-accent hover:bg-accent-hover"
            >
              {entry ? "Edit your log" : `Log ${work.title}`}
            </Link>
          </aside>
        </div>

        <section id="reviews" aria-label="Reviews" className="mt-12 scroll-mt-6 border-t border-line pt-10">
          <h2 className="mb-6 mt-0 text-[22px] font-bold">Reviews</h2>
          {work.reviews.length > 0 ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-x-16 gap-y-9">
              {work.reviews.map((r) => (
                <article key={r.id}>
                  <div className="flex items-center gap-3">
                    <Avatar user={r.user} />
                    <div>
                      <Link href={`/u/${r.user.username}`} className="text-[15px] font-semibold no-underline">
                        {r.user.username}
                      </Link>
                      {r.rating != null && <div className="text-[13px] text-muted">{starAverage(r.rating)}</div>}
                    </div>
                  </div>
                  <SpoilerText hidden={r.containsSpoilers} label="Contains spoilers: show review">
                    <p className="mt-3 text-[15px] leading-[1.55]">{r.text}</p>
                  </SpoilerText>
                </article>
              ))}
            </div>
          ) : (
            <p className="text-muted">No reviews yet. Log it and write the first one.</p>
          )}
          {work.reviewCount > work.reviews.length && (
            <Link
              href={withParams(here, current, { reviews: "all" }) + "#reviews"}
              scroll={false}
              className="mt-8 inline-flex h-12 items-center rounded-full bg-ink/[.06] px-6 text-[15px] font-semibold no-underline hover:bg-ink/[.1]"
            >
              Show all {work.reviewCount} reviews
            </Link>
          )}
        </section>

        <section aria-label="On lists" className="mt-12 border-t border-line pt-10">
          <h2 className="mb-6 mt-0 text-[22px] font-bold">On lists</h2>
          {work.lists.length ? (
            work.lists.map((l) => (
              <p key={l.id} className="mb-1.5 mt-0 text-sm">
                <Link href={`/lists/${l.id}`}>{l.title}</Link> <span className="text-muted">· {l.itemCount} works by {l.owner}</span>
              </p>
            ))
          ) : (
            <p className="m-0 text-sm text-muted">Not on any lists yet.</p>
          )}
        </section>
      </main>

      {sp.log && (
        <LogDialog
          work={work}
          franchise={franchise}
          relation={relation}
          entry={entry}
          ratingScale={ratingScale}
          closeHref={withParams(here, current, {})}
          signInHref={me ? null : `/sign-in?next=${encodeURIComponent(logHref)}`}
        />
      )}
    </>
  );
}
