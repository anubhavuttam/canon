import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  MEDIA_LABELS,
  MEDIA_PLURALS,
  ORDER_KINDS,
  ORDER_LABELS,
  describeProgress,
  describeUnits,
  pickOrder,
  starAverage,
  statusLabel,
  type FranchiseDetail,
  type MediaType,
  type OrderKind,
  type OrderStepDto,
  type UserEntryDto,
  type WorkSummary,
} from "@canon/core";
import { FollowFranchiseButton, ShareButton, UpNextOrderNote } from "../../../components/FranchiseActions";
import { LogDialog } from "../../../components/LogDialog";
import { MediumNav } from "../../../components/MediumNav";
import { SpoilerText } from "../../../components/SpoilerText";
import { ArtTile, Avatar, Icon, ICONS } from "../../../components/ui";
import { api, personalApi } from "../../../lib/api";
import { relationText, shortTitle, withParams } from "../../../lib/franchise";
import { getMe } from "../../../lib/session";

type Search = { order?: string; medium?: string; log?: string; reviews?: string };
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Search> };

const asOrderKind = (v?: string): OrderKind | undefined =>
  (ORDER_KINDS as readonly string[]).includes(v ?? "") ? (v as OrderKind) : undefined;

const TONES: Record<string, { bg: string; fg: string; dashed?: boolean }> = {
  "source-1": { bg: "#dfe9d6", fg: "#222" },
  "source-2": { bg: "#cfdfc2", fg: "#222" },
  "source-3": { bg: "#f3dfc8", fg: "#222" },
  "source-4": { bg: "#ecd2b4", fg: "#222" },
  "source-5": { bg: "#e4c49f", fg: "#222" },
  "adapt-1": { bg: "#3f6a52", fg: "#fff" },
  "adapt-2": { bg: "#a5612f", fg: "#fff" },
  "adapt-3": { bg: "#2d4a6b", fg: "#fff" },
  "adapt-4": { bg: "#6b3f5a", fg: "#fff" },
  pending: { bg: "transparent", fg: "var(--color-muted)", dashed: true },
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const f = await api.getFranchise(slug).catch(() => null);
  if (!f) return { title: "Franchise" };
  return {
    title: `${f.name}: every version, in order`,
    description: f.tagline ?? f.description ?? `Every ${f.name} story in chronological and release order.`,
  };
}

function mediaList(media: MediaType[]): string {
  return media.map((m) => MEDIA_PLURALS[m]).join(", ");
}

function statusLine(work: WorkSummary, entry: UserEntryDto | undefined): string {
  if (!entry) return "Not logged";
  const label = entry.fullCompletion ? "100% complete" : statusLabel(entry.status, work.type);
  const partial = entry.status !== "completed" && entry.progress > 0 ? describeProgress(work.progressUnit, entry.progress, work.totalUnits) : "";
  return [label, partial].filter(Boolean).join(" · ");
}

/** Why this is next: shown under "Next up". */
function whyNext(f: FranchiseDetail, step: OrderStepDto, entry: UserEntryDto | undefined): string {
  const order = f.order!;
  if (step.state === "in_progress" && entry) {
    return `You're ${describeProgress(step.work.progressUnit, entry.progress, step.work.totalUnits)} in.`;
  }
  const left = order.steps.filter((s) => s.state !== "done" && s.state !== "dropped").length;
  if (left === 1) return "It's the only part of the story you haven't logged.";
  return order.kind === "chronological" ? "It's next in the story's own order." : "It's next by release date.";
}

export default async function FranchisePage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const requested = asOrderKind(sp.order);
  const [franchise, me] = await Promise.all([
    personalApi.getFranchise(slug, { order: requested, reviews: sp.reviews === "all" ? "all" : undefined }),
    getMe().catch(() => null),
  ]);
  if (!franchise) notFound();

  const f = franchise;
  const order = f.order;
  const steps = order?.steps ?? [];
  const entryByWork = new Map(f.myEntries.map((e) => [e.workId, e]));
  const published = new Set(f.orders.map((o) => o.kind));
  const nextIndex = order?.progress.nextIndex ?? null;
  const nextStep = nextIndex != null ? steps[nextIndex] : undefined;
  const current: Search = { order: sp.order, medium: sp.medium, reviews: sp.reviews };
  const here = `/franchise/${f.slug}`;
  const logHref = (w: { slug: string }) => withParams(here, current, { log: w.slug });

  const filter = (MEDIA_PLURALS as Record<string, string>)[sp.medium ?? ""] ? (sp.medium as MediaType) : undefined;
  const shownSteps = steps.filter((s) => !filter || s.work.type === filter);
  const inOrder = new Set(steps.map((s) => s.work.id));
  const outside = f.works.filter((w) => !inOrder.has(w.id) && (!filter || w.type === filter));
  const gallery = (steps.length ? steps.map((s) => s.work) : f.works).slice(0, 5);
  const years = f.years.first ? (f.years.first === f.years.last ? `${f.years.first}` : `${f.years.first}–${f.years.last}`) : null;
  const rated = f.works.filter((w) => w.averageRating != null);

  // Log dialog (?log=slug), over the page.
  const logWork = sp.log ? f.works.find((w) => w.slug === sp.log) : undefined;
  const logStepIndex = logWork ? steps.findIndex((s) => s.work.id === logWork.id) : -1;
  const logSynopsis = logStepIndex >= 0 ? steps[logStepIndex]!.work.synopsis : null;

  return (
    <>
      <MediumNav label="Mediums" href={(m) => (m ? `/?medium=${m}` : "/")} />
      <main id="top" className="mx-auto max-w-[1120px] px-6 pb-16 pt-7">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="m-0 text-[28px] font-bold">{f.name}</h1>
            <p className="mt-1.5 text-sm text-muted">
              {["Franchise", `${f.works.length} works`, years, mediaList(f.media)].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="flex gap-2">
            <ShareButton title={f.name} />
            {me && <FollowFranchiseButton slug={f.slug} following={Boolean(f.following)} shownOrder={order?.kind ?? null} />}
          </div>
        </div>

        {gallery.length > 0 && (
          <section aria-label="Gallery" className="relative grid grid-cols-2 gap-2 overflow-hidden rounded-2xl md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] md:grid-rows-[200px_200px]">
            {gallery.map((w, i) => (
              <Link
                key={w.id}
                href={logHref(w)}
                scroll={false}
                className={`relative block no-underline ${i === 0 ? "col-span-2 h-[260px] md:col-span-1 md:row-span-2 md:h-auto" : "h-[160px] md:h-auto"}`}
              >
                <ArtTile
                  work={w}
                  badge={null}
                  showTitle={false}
                  rounded="rounded-none"
                  className="h-full w-full"
                  sizes={i === 0 ? "(max-width: 768px) 100vw, 540px" : "(max-width: 768px) 50vw, 270px"}
                  priority
                />
                <span className="absolute bottom-3 left-3.5 text-white [text-shadow:0_1px_6px_rgba(0,0,0,.4)]">
                  <span className="block text-[11px] font-semibold opacity-90">
                    {[MEDIA_LABELS[w.type], w.releaseYear, relationText(f, w.id) === "The original" ? "Original" : null].filter(Boolean).join(" · ")}
                  </span>
                  <span className={`block font-bold ${i === 0 ? "text-2xl" : "text-[15px] font-bold"}`}>{shortTitle(w.title, f.name)}</span>
                </span>
              </Link>
            ))}
            <a
              href="#works"
              className="absolute bottom-[18px] right-[18px] flex items-center gap-2 rounded-full bg-surface/90 px-4 py-2 text-sm font-semibold no-underline shadow-[var(--elev-card)] backdrop-blur-sm hover:bg-surface"
            >
              <Icon d={ICONS.grid} size={14} strokeWidth={4} />
              Show all {f.works.length} works
            </a>
          </section>
        )}

        <div className="mt-10 flex flex-wrap items-start gap-16">
          <div className="min-w-0 flex-[999_1_560px]">
            {(f.tagline || f.createdBy) && (
              <div className="border-b border-line pb-7">
                {f.tagline && <h2 className="m-0 text-[22px] font-bold">{f.tagline}</h2>}
                {f.createdBy && <p className="mt-1.5 text-[15px] text-muted">{f.createdBy}</p>}
              </div>
            )}
            {f.highlights.length > 0 && (
              <div className="flex flex-col gap-6 border-b border-line py-7">
                {f.highlights.map((h) => (
                  <div key={h.title} className="flex gap-5">
                    <Icon d={(ICONS as Record<string, string>)[h.icon] ?? ICONS.info} size={28} strokeWidth={1.6} />
                    <div>
                      <div className="text-base font-semibold">{h.title}</div>
                      <div className="mt-0.5 text-sm text-muted">{h.text}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {f.description && <p className="mt-7 text-base leading-relaxed">{f.description}</p>}
          </div>

          <aside aria-label="Your progress" className="flex-[1_1_320px] rounded-2xl border border-line bg-surface p-6 shadow-[var(--elev-card)]">
            {order ? (
              <>
                <div className="flex items-baseline justify-between">
                  <div>
                    <span className="text-[22px] font-bold">
                      {order.progress.done} of {order.progress.total}
                    </span>
                    <span className="text-[15px] text-muted"> done</span>
                  </div>
                  {f.myAverageRating != null && <div className="text-sm font-semibold">{starAverage(f.myAverageRating)} your avg</div>}
                </div>
                <div
                  role="img"
                  aria-label={`${order.progress.done} of ${order.progress.total} done`}
                  className="mt-4 grid gap-1"
                  style={{ gridTemplateColumns: `repeat(${Math.max(1, steps.length)}, minmax(0, 1fr))` }}
                >
                  {steps.map((s) => (
                    <span
                      key={s.work.id}
                      title={s.work.title}
                      className="h-2 rounded-full"
                      style={{
                        background:
                          s.state === "done"
                            ? "var(--color-accent)"
                            : s.state === "in_progress"
                              ? "color-mix(in srgb, var(--color-accent) 35%, transparent)"
                              : "var(--color-line-strong)",
                      }}
                    />
                  ))}
                </div>
                {nextStep ? (
                  <>
                    <div className="mt-5 rounded-2xl bg-soft">
                      <div className="border-b border-line px-4 py-3">
                        <div className="text-xs font-bold">Next up · step {nextStep.position + 1}</div>
                        <div className="mt-0.5 text-sm">
                          {shortTitle(nextStep.work.title, f.name)} ·{" "}
                          {[MEDIA_LABELS[nextStep.work.type], describeUnits(nextStep.work.progressUnit, nextStep.work.totalUnits)].filter(Boolean).join(", ")}
                        </div>
                      </div>
                      <div className="px-4 py-3">
                        <div className="text-xs font-bold">Why</div>
                        <div className="mt-0.5 text-sm">{whyNext(f, nextStep, entryByWork.get(nextStep.work.id))}</div>
                      </div>
                    </div>
                    <Link
                      href={logHref(nextStep.work)}
                      scroll={false}
                      className="mt-4 flex h-12 w-full items-center justify-center rounded-lg bg-accent text-[15px] font-semibold text-on-accent no-underline hover:text-on-accent hover:bg-accent-hover"
                    >
                      Log {shortTitle(nextStep.work.title, f.name)}
                    </Link>
                  </>
                ) : (
                  <p className="mt-5 rounded-2xl bg-soft p-4 text-sm font-semibold">Every step is done. Time for a rewatch?</p>
                )}
                <div className="mt-3 flex flex-col gap-1.5">
                  {f.following && (
                    <UpNextOrderNote slug={f.slug} upNextOrder={f.following.preferredOrder ?? pickOrder([...published])} shownOrder={order.kind} />
                  )}
                  <p className="m-0 text-center text-[13px] text-muted">Logged works also count toward your year in review.</p>
                </div>
              </>
            ) : (
              <p className="m-0 text-sm text-muted">No order for this franchise yet.</p>
            )}
          </aside>
        </div>

        <section id="works" className="mt-12 scroll-mt-6 border-t border-line pt-10">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <h2 className="m-0 text-[22px] font-bold">Every version, in {order ? ORDER_LABELS[order.kind].toLowerCase() : "release order"}</h2>
            <nav aria-label="Order" className="flex rounded-full bg-ink/[.06] p-1">
              {ORDER_KINDS.map((kind) =>
                published.has(kind) ? (
                  <Link
                    key={kind}
                    href={withParams(here, current, { order: kind }) + "#works"}
                    scroll={false}
                    aria-current={order?.kind === kind ? "page" : undefined}
                    className={`flex h-10 items-center rounded-full px-[18px] text-sm font-semibold no-underline ${
                      order?.kind === kind ? "bg-ink text-paper hover:text-paper" : "text-ink"
                    }`}
                  >
                    {kind === "release" ? "Release" : "Chronological"}
                  </Link>
                ) : (
                  <span key={kind} title="No editor-approved chronological order yet" className="flex h-10 items-center px-[18px] text-sm font-semibold text-muted/70">
                    Chronological · soon
                  </span>
                ),
              )}
            </nav>
          </div>
          {order && (
            <p className="-mt-1 mb-4 text-[13px] text-muted">
              Source: {order.sourceUrl ? <a href={order.sourceUrl}>{order.source}</a> : order.source}
            </p>
          )}
          {/* Links that filter the page, so a nav with aria-current, not ARIA tabs (which promise arrow keys and tab panels). */}
          <nav aria-label="Filter by medium" className="mb-6 flex gap-2 overflow-x-auto pb-1">
            {[undefined, ...f.media].map((m) => {
              const sel = m === filter;
              const n = m ? f.works.filter((w) => w.type === m).length : f.works.length;
              return (
                <Link
                  key={m ?? "all"}
                  aria-current={sel ? "page" : undefined}
                  href={withParams(here, current, { medium: m }) + "#works"}
                  scroll={false}
                  className={`flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-semibold no-underline ${sel ? "bg-ink text-paper hover:text-paper" : "inset-ring inset-ring-line-strong hover:inset-ring-ink"}`}
                >
                  {m ? MEDIA_PLURALS[m] : "All"} <span className="font-medium opacity-60">{n}</span>
                </Link>
              );
            })}
          </nav>

          <ol className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-x-5 gap-y-7">
            {shownSteps.map((s) => {
              const i = steps.indexOf(s);
              const entry = entryByWork.get(s.work.id);
              const isNext = i === nextIndex;
              return (
                <li key={s.work.id}>
                  <Link href={logHref(s.work)} scroll={false} className="group flex flex-col gap-2.5 no-underline">
                    <ArtTile
                      work={s.work}
                      badge={MEDIA_LABELS[s.work.type]}
                      className={`aspect-[2/3] transition group-hover:shadow-lg ${isNext ? "ring-[3px] ring-accent ring-offset-2 ring-offset-paper" : ""}`}
                    >
                      <span
                        className={`absolute right-2.5 top-2.5 grid h-7 min-w-7 place-items-center rounded-full px-1.5 text-xs font-bold ${
                          s.state === "done" ? "bg-ink text-paper" : isNext ? "bg-accent text-on-accent" : "bg-surface/90 text-ink backdrop-blur-sm"
                        }`}
                        aria-label={s.state === "done" ? `Step ${i + 1}, done` : `Step ${i + 1}`}
                      >
                        {s.state === "done" ? "✓" : i + 1}
                      </span>
                      {isNext && (
                        <span className="absolute inset-x-0 top-12 mx-auto w-fit rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-on-accent">
                          Up next
                        </span>
                      )}
                    </ArtTile>
                    <div className="flex justify-between gap-2">
                      <h3 className="m-0 text-[15px] font-semibold">{shortTitle(s.work.title, f.name)}</h3>
                      <span className="whitespace-nowrap text-sm">{starAverage(s.work.averageRating)}</span>
                    </div>
                    <div className="-mt-1.5 text-sm text-muted">
                      {[s.work.releaseYear, describeUnits(s.work.progressUnit, s.work.totalUnits)].filter(Boolean).join(" · ")}
                    </div>
                    {relationText(f, s.work.id) && <div className="-mt-1.5 text-sm text-muted">{relationText(f, s.work.id)}</div>}
                    {s.note && (
                      <div className="-mt-1 text-[13px] italic text-muted">
                        {s.noteSpoiler && f.spoilerSafe && nextIndex != null && i > nextIndex ? "Note hidden (spoilers)" : s.note}
                      </div>
                    )}
                    <div className={`text-sm font-bold ${s.state === "in_progress" ? "text-accent-fg" : ""}`}>{statusLine(s.work, entry)}</div>
                  </Link>
                </li>
              );
            })}
          </ol>
          {shownSteps.length === 0 && outside.length === 0 && <p className="text-muted">No {filter ? MEDIA_PLURALS[filter].toLowerCase() : "works"} here yet.</p>}

          {outside.length > 0 && (
            <div className="mt-10">
              <h3 className="m-0 text-lg font-bold">Outside this order</h3>
              <p className="mb-5 mt-1 text-sm text-muted">Standalone stories that sit outside the timeline. Enjoy them any time.</p>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-x-5 gap-y-7">
                {outside.map((w) => (
                  <li key={w.id}>
                    <Link href={logHref(w)} scroll={false} className="flex flex-col gap-2.5 no-underline">
                      <ArtTile work={w} className="aspect-[2/3]" />
                      <div className="flex justify-between gap-2">
                        <span className="text-[15px] font-semibold">{shortTitle(w.title, f.name)}</span>
                        <span className="text-sm">{starAverage(w.averageRating)}</span>
                      </div>
                      <div className="-mt-1.5 text-sm text-muted">{[w.releaseYear, describeUnits(w.progressUnit, w.totalUnits)].filter(Boolean).join(" · ")}</div>
                      <div className="text-sm font-bold">{statusLine(w, entryByWork.get(w.id))}</div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {f.adaptationMap && (
          <section className="mt-12 border-t border-line pt-10">
            <h2 className="m-0 text-[22px] font-bold">Adaptation map</h2>
            <p className="mb-6 mt-1.5 text-[15px] text-muted">{f.adaptationMap.intro}</p>
            <div className="grid grid-cols-[110px_minmax(0,1fr)] items-center gap-x-4 gap-y-3.5">
              {f.adaptationMap.rows.map((row) => (
                <div key={row.label} className="contents">
                  <div className="text-sm font-semibold">{row.label}</div>
                  <div className="flex h-11 gap-[3px] text-xs font-semibold">
                    {row.segments.map((seg, i) => {
                      const tone = TONES[seg.tone] ?? TONES["source-1"]!;
                      return (
                        <div
                          key={seg.label}
                          title={seg.label}
                          className={`flex items-center overflow-hidden whitespace-nowrap px-2.5 ${i === 0 ? "rounded-l-lg" : ""} ${i === row.segments.length - 1 ? "rounded-r-lg" : ""}`}
                          style={{ flex: seg.size, background: tone.bg, color: tone.fg, border: tone.dashed ? "2px dashed var(--color-edge)" : undefined }}
                        >
                          {seg.label}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            {f.adaptationMap.callout && (
              <div className="mt-6 flex items-center gap-4 rounded-2xl bg-soft px-5 py-[18px]">
                <Icon d={ICONS.arrow} size={24} strokeWidth={2} />
                <div className="text-[15px]">
                  <b>{f.adaptationMap.callout.lead}</b> {f.adaptationMap.callout.text}
                </div>
              </div>
            )}
          </section>
        )}

        <section id="reviews" className="mt-12 scroll-mt-6 border-t border-line pt-10">
          <h2 className="mb-6 mt-0 text-[22px] font-bold">
            {f.communityAverage != null ? `${starAverage(f.communityAverage)} · ` : ""}How each version rates
          </h2>
          {rated.length ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-x-16 gap-y-3.5">
              {(steps.length ? [...steps.map((s) => s.work), ...outside] : f.works)
                .filter((w) => w.averageRating != null)
                .map((w) => (
                  <div key={w.id} className="flex items-center gap-3.5 text-sm tabular-nums">
                    <Link href={`/work/${w.slug}`} className="flex-[0_0_150px] truncate no-underline" title={w.title}>
                      {shortTitle(w.title, f.name)}
                    </Link>
                    <span className="h-1 flex-1 overflow-hidden rounded-sm bg-line-strong">
                      <span className="block h-full bg-ink" style={{ width: `${w.averageRating}%` }} />
                    </span>
                    <span className="flex-[0_0_28px] text-right font-semibold">{((w.averageRating ?? 0) / 20).toFixed(1)}</span>
                  </div>
                ))}
            </div>
          ) : (
            <p className="text-muted">No ratings yet. Be the first to log one.</p>
          )}

          {f.reviews.length > 0 && (
            <div className="mt-10 grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-x-16 gap-y-9">
              {f.reviews.map((r) => (
                <article key={r.id}>
                  <div className="flex items-center gap-3">
                    <Avatar user={r.user} />
                    <div>
                      <Link href={`/u/${r.user.username}`} className="text-[15px] font-semibold no-underline">
                        {r.user.username}
                      </Link>
                      <div className="text-[13px] text-muted">
                        {shortTitle(r.work.title, f.name)}
                        {r.rating != null && ` · ${starAverage(r.rating)}`}
                      </div>
                    </div>
                  </div>
                  <SpoilerText hidden={r.containsSpoilers} label="Contains spoilers: show review">
                    <p className="mt-3 text-[15px] leading-[1.55]">{r.text}</p>
                  </SpoilerText>
                </article>
              ))}
            </div>
          )}
          {f.reviewCount > f.reviews.length && (
            <Link
              href={withParams(here, current, { reviews: "all" }) + "#reviews"}
              scroll={false}
              className="mt-8 inline-flex h-12 items-center rounded-lg bg-surface inset-ring inset-ring-ink px-6 text-[15px] font-semibold no-underline hover:bg-soft"
            >
              Show all {f.reviewCount} reviews
            </Link>
          )}
        </section>

        <section className="mt-12 border-t border-line pt-10">
          <h2 className="mb-6 mt-0 text-[22px] font-bold">Things to know</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-8">
            <div>
              <h3 className="mb-3 mt-0 text-base font-semibold">Where fans started</h3>
              {f.fansStarted.length ? (
                f.fansStarted.map((s) => (
                  <p key={s.work.id} className="mb-1.5 mt-0 text-sm">
                    {shortTitle(s.work.title, f.name)} ({MEDIA_LABELS[s.work.type].toLowerCase()}): {s.percent}%
                  </p>
                ))
              ) : (
                <p className="m-0 text-sm text-muted">Not enough logs yet.</p>
              )}
            </div>
            <div>
              <h3 className="mb-3 mt-0 text-base font-semibold">Content notes</h3>
              {f.contentNotes.length ? (
                f.contentNotes.map((n) => (
                  <p key={n} className="mb-1.5 mt-0 text-sm">
                    {n}
                  </p>
                ))
              ) : (
                <p className="m-0 text-sm text-muted">None added yet.</p>
              )}
            </div>
            <div>
              <h3 className="mb-3 mt-0 text-base font-semibold">On lists</h3>
              {f.lists.length ? (
                f.lists.map((l) => (
                  <p key={l.id} className="mb-1.5 mt-0 text-sm">
                    <Link href={`/lists/${l.id}`}>{l.title}</Link> <span className="text-muted">· {l.itemCount} works by {l.owner}</span>
                  </p>
                ))
              ) : (
                <p className="m-0 text-sm text-muted">Not on any lists yet.</p>
              )}
            </div>
          </div>
        </section>
      </main>

      {logWork && (
        <LogDialog
          work={{ ...logWork, synopsis: logSynopsis ?? null }}
          franchise={{ slug: f.slug, name: f.name }}
          relation={relationText(f, logWork.id)}
          entry={entryByWork.get(logWork.id) ?? null}
          ratingScale={me?.ratingScale ?? "stars5"}
          closeHref={withParams(here, current, {})}
          hideSynopsis={f.spoilerSafe && nextIndex != null && logStepIndex > nextIndex && steps[logStepIndex]?.state !== "done"}
          signInHref={me ? null : `/sign-in?next=${encodeURIComponent(logHref(logWork))}`}
        />
      )}
    </>
  );
}
