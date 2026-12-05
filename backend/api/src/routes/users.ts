import { and, asc, count, desc, eq, gte, inArray, isNotNull, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  ENTRY_STATUSES,
  MEDIA_TYPES,
  STAT_UNITS,
  diaryQuery,
  hoursPerUnit,
  orderProgress,
  pickOrder,
  statsQuery,
  tasteType,
  type CompareDto,
  type DiaryPage,
  type ListSummaryDto,
  type LoggedWorkDto,
  type MediaType,
  type ProfileDto,
  type StatsDto,
  type UserSummary,
  type YearInReviewDto,
} from "@canon/core";
import {
  follows,
  franchises,
  franchiseWorks,
  listItems,
  lists,
  logEvents,
  userEntries,
  userFavourites,
  users,
  viewingOrders,
  works,
  type Db,
} from "@canon/db";
import { requireUser } from "../auth";
import { diaryEntry, loadSteps, toEntryDto, toUserSummary, toWorkSummary } from "../mappers";

const usernameParams = z.object({ username: z.string().min(1).max(64) });
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const round1 = (n: number) => Math.round(n * 10) / 10;
const DIARY_PAGE = 50;

type WorkRow = typeof works.$inferSelect;
type EventRow = typeof logEvents.$inferSelect;

/** Units a log covers: progress gained, or a whole work for a rewatch. */
function unitsOf(ev: EventRow, work: WorkRow): number {
  if (ev.isRewatch && ev.progressDelta <= 0) return work.totalUnits ?? 0;
  return Math.max(0, ev.progressDelta);
}

function hoursOf(ev: EventRow, work: WorkRow): number {
  if (work.progressUnit === "none") return ev.status === "completed" ? hoursPerUnit(work.type, "none") : 0;
  return unitsOf(ev, work) * hoursPerUnit(work.type, work.progressUnit);
}

/** Logs a viewer may see: shared ones, plus private ones only when they are the author. */
const visibleTo = (viewerId: string | null) =>
  viewerId ? or(eq(logEvents.shared, true), eq(logEvents.userId, viewerId)) : eq(logEvents.shared, true);

export async function loadEvents(
  db: Db,
  userId: string,
  viewerId: string | null,
  range: { from?: string; to?: string },
) {
  return db
    .select({ ev: logEvents, work: works })
    .from(logEvents)
    .innerJoin(works, eq(works.id, logEvents.workId))
    .where(
      and(
        eq(logEvents.userId, userId),
        visibleTo(viewerId),
        range.from ? gte(logEvents.loggedOn, range.from) : undefined,
        range.to ? lte(logEvents.loggedOn, range.to) : undefined,
      ),
    )
    .orderBy(asc(logEvents.loggedOn), asc(logEvents.createdAt));
}

type Events = Awaited<ReturnType<typeof loadEvents>>;

function mediumStats(events: Events) {
  const acc = new Map<MediaType, { units: number; works: Set<string>; completions: number; hours: number }>();
  for (const { ev, work } of events) {
    const a = acc.get(work.type) ?? { units: 0, works: new Set<string>(), completions: 0, hours: 0 };
    a.units += unitsOf(ev, work);
    a.works.add(work.id);
    if (ev.status === "completed" && (ev.progressDelta > 0 || ev.isRewatch || work.progressUnit === "none")) a.completions++;
    a.hours += hoursOf(ev, work);
    acc.set(work.type, a);
  }
  return MEDIA_TYPES.flatMap((type) => {
    const a = acc.get(type);
    if (!a) return [];
    const unit = STAT_UNITS[type];
    const n = unit.measure === "units" ? a.units : type === "movie" ? a.completions : a.works.size;
    if (n === 0 && a.hours === 0) return [];
    return [{ type, count: n, unitLabel: n === 1 ? unit.singular : unit.plural, hours: Math.round(a.hours) }];
  });
}

export function computeStats(events: Events, range: "year" | "all", year: number, today = new Date()): StatsDto {
  const mediums = mediumStats(events);
  const thisYear = today.getUTCFullYear();

  let activity: StatsDto["activity"];
  if (range === "year") {
    const perMonth = Array.from({ length: 12 }, () => 0);
    for (const { ev } of events) perMonth[Number(ev.loggedOn.slice(5, 7)) - 1]!++;
    activity = perMonth.map((n, i) => ({
      label: MONTHS[i]![0]!,
      name: `${MONTHS[i]} ${year}`,
      count: n,
      future: year > thisYear || (year === thisYear && i > today.getUTCMonth()),
    }));
  } else {
    const first = events.length ? Number(events[0]!.ev.loggedOn.slice(0, 4)) : thisYear;
    const start = Math.min(first, thisYear - 4);
    activity = Array.from({ length: thisYear - start + 1 }, (_, i) => {
      const y = start + i;
      return { label: String(y), name: String(y), count: events.filter((e) => e.ev.loggedOn.startsWith(String(y))).length, future: false };
    });
  }

  // Latest rating per work in range.
  const latest = new Map<string, number>();
  for (const { ev } of events) if (ev.rating != null) latest.set(ev.workId, ev.rating);
  const ratings = [...latest.values()];
  const ratingDistribution = [0, 0, 0, 0, 0];
  for (const r of ratings) ratingDistribution[Math.min(4, Math.max(0, Math.ceil(r / 20) - 1))]!++;

  return {
    range,
    year,
    worksLogged: new Set(events.map((e) => e.work.id)).size,
    since: events[0]?.ev.loggedOn ?? null,
    totalHours: mediums.reduce((s, m) => s + m.hours, 0),
    mediums,
    activity,
    ratingDistribution,
    averageRating: ratings.length ? Math.round(ratings.reduce((a, b) => a + b, 0) / ratings.length) : null,
    diary: [...events].reverse().slice(0, 6).map(({ ev, work }) => diaryEntry(ev, work)),
  };
}

const CHIP_NOUNS: Record<MediaType, [string, string]> = {
  anime: ["anime season", "anime seasons"],
  manga: ["manga", "manga"],
  light_novel: ["light novel", "light novels"],
  game: ["game", "games"],
  movie: ["film", "films"],
  show: ["season", "seasons"],
  book: ["book", "books"],
  comic: ["comic", "comics"],
};
const VERBS: Record<MediaType, string> = {
  anime: "watched",
  show: "watched",
  movie: "watched",
  manga: "read",
  light_novel: "read",
  book: "read",
  comic: "read",
  game: "played",
};

export const userRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    const findUser = async (username: string) =>
      (await db.select().from(users).where(eq(users.username, username)).limit(1))[0] ?? null;

    const isFollowing = async (followerId: string | null, followeeId: string) =>
      followerId
        ? (await db
            .select({ one: sql`1` })
            .from(follows)
            .where(and(eq(follows.followerId, followerId), eq(follows.followeeId, followeeId)))
            .limit(1)).length > 0
        : false;

    app.get("/users/:username", { schema: { params: usernameParams } }, async (req, reply): Promise<ProfileDto | undefined> => {
      const user = await findUser(req.params.username);
      if (!user) return reply.code(404).send({ error: "User not found" });

      const [logged, reviews, followers, following, favs, entries, followedByMe] = await Promise.all([
        db.select({ n: count() }).from(userEntries).where(eq(userEntries.userId, user.id)),
        db.select({ n: count() }).from(logEvents).where(and(eq(logEvents.userId, user.id), isNotNull(logEvents.review), visibleTo(req.userId))),
        db.select({ n: count() }).from(follows).where(eq(follows.followeeId, user.id)),
        db.select({ n: count() }).from(follows).where(eq(follows.followerId, user.id)),
        db
          .select({ work: works })
          .from(userFavourites)
          .innerJoin(works, eq(works.id, userFavourites.workId))
          .where(eq(userFavourites.userId, user.id))
          .orderBy(asc(userFavourites.position)),
        db
          .select({ entry: userEntries, work: works, franchise: franchises })
          .from(userEntries)
          .innerJoin(works, eq(works.id, userEntries.workId))
          .innerJoin(franchiseWorks, eq(franchiseWorks.workId, works.id))
          .innerJoin(franchises, eq(franchises.id, franchiseWorks.franchiseId))
          .where(eq(userEntries.userId, user.id)),
        isFollowing(req.userId, user.id),
      ]);

      // Franchises across mediums: progress through each franchise's default order.
      const franchiseIds = [...new Set(entries.map((e) => e.franchise.id))];
      const orders = franchiseIds.length
        ? await db
            .select()
            .from(viewingOrders)
            .where(and(inArray(viewingOrders.franchiseId, franchiseIds), eq(viewingOrders.status, "published")))
        : [];
      const chosen = franchiseIds.flatMap((fid) => {
        const available = orders.filter((o) => o.franchiseId === fid);
        const kind = pickOrder(available.map((o) => o.kind));
        const o = available.find((x) => x.kind === kind);
        return o ? [{ fid, orderId: o.id }] : [];
      });
      const steps = await loadSteps(
        db,
        chosen.map((c) => c.orderId),
      );
      const franchisesOut = chosen
        .map(({ fid, orderId }) => {
          const mine = entries.filter((e) => e.franchise.id === fid);
          const p = orderProgress(
            (steps.get(orderId) ?? []).map((s) => s.work),
            mine.map((m) => m.entry),
          );
          return {
            slug: mine[0]!.franchise.slug,
            name: mine[0]!.franchise.name,
            done: p.done,
            total: p.total,
            media: [...new Set(mine.map((m) => m.work.type))],
            last: Math.max(...mine.map((m) => m.entry.updatedAt.getTime())),
          };
        })
        .sort((a, b) => b.last - a.last)
        .map(({ last: _last, ...f }) => f);

      return {
        user: { ...toUserSummary(user), bio: user.bio, memberSince: user.createdAt.toISOString() },
        counts: {
          logged: logged[0]?.n ?? 0,
          reviews: reviews[0]?.n ?? 0,
          followers: followers[0]?.n ?? 0,
          following: following[0]?.n ?? 0,
        },
        isMe: req.userId === user.id,
        followedByMe,
        favourites: favs.map((f) => toWorkSummary(f.work)),
        franchises: franchisesOut,
      };
    });

    app.get(
      "/users/:username/stats",
      { schema: { params: usernameParams, querystring: statsQuery } },
      async (req, reply): Promise<StatsDto | undefined> => {
        const user = await findUser(req.params.username);
        if (!user) return reply.code(404).send({ error: "User not found" });
        const year = req.query.year ?? new Date().getUTCFullYear();
        const range = req.query.range;
        const events = await loadEvents(db, user.id, req.userId, range === "year" ? { from: `${year}-01-01`, to: `${year}-12-31` } : {});
        return computeStats(events, range, year);
      },
    );

    // The whole diary, newest first: shared logs, plus private ones when the author is looking.
    app.get(
      "/users/:username/diary",
      { schema: { params: usernameParams, querystring: diaryQuery } },
      async (req, reply): Promise<DiaryPage | undefined> => {
        const user = await findUser(req.params.username);
        if (!user) return reply.code(404).send({ error: "User not found" });
        const { page } = req.query;
        const rows = await db
          .select({ ev: logEvents, work: works })
          .from(logEvents)
          .innerJoin(works, eq(works.id, logEvents.workId))
          .where(and(eq(logEvents.userId, user.id), visibleTo(req.userId)))
          .orderBy(desc(logEvents.loggedOn), desc(logEvents.createdAt), desc(logEvents.id))
          .limit(DIARY_PAGE + 1)
          .offset((page - 1) * DIARY_PAGE);
        return {
          entries: rows.slice(0, DIARY_PAGE).map(({ ev, work }) => diaryEntry(ev, work)),
          nextPage: rows.length > DIARY_PAGE ? page + 1 : null,
        };
      },
    );

    app.get(
      "/users/:username/year/:year",
      { schema: { params: usernameParams.extend({ year: z.coerce.number().int().min(1970).max(3000) }) } },
      async (req, reply): Promise<YearInReviewDto | undefined> => {
        const user = await findUser(req.params.username);
        if (!user) return reply.code(404).send({ error: "User not found" });
        const { year } = req.params;
        const events = await loadEvents(db, user.id, req.userId, { from: `${year}-01-01`, to: `${year}-12-31` });
        const stats = computeStats(events, "year", year);

        const workIds = [...new Set(events.map((e) => e.work.id))];
        const links = workIds.length
          ? await db
              .select({ workId: franchiseWorks.workId, franchise: franchises })
              .from(franchiseWorks)
              .innerJoin(franchises, eq(franchises.id, franchiseWorks.franchiseId))
              .where(inArray(franchiseWorks.workId, workIds))
          : [];

        // Per franchise: hours and the works logged in each medium.
        const perFranchise = new Map<string, { f: (typeof links)[number]["franchise"]; hours: number; byType: Map<MediaType, Set<string>>; topWork: Map<string, number> }>();
        const perWork = new Map<string, { work: WorkRow; units: number; hours: number }>();
        for (const { ev, work } of events) {
          const h = hoursOf(ev, work);
          const pw = perWork.get(work.id) ?? { work, units: 0, hours: 0 };
          pw.units += unitsOf(ev, work);
          pw.hours += h;
          perWork.set(work.id, pw);
          for (const l of links.filter((x) => x.workId === work.id)) {
            const pf = perFranchise.get(l.franchise.id) ?? { f: l.franchise, hours: 0, byType: new Map(), topWork: new Map() };
            pf.hours += h;
            pf.byType.set(work.type, (pf.byType.get(work.type) ?? new Set()).add(work.id));
            pf.topWork.set(work.id, (pf.topWork.get(work.id) ?? 0) + h);
            perFranchise.set(l.franchise.id, pf);
          }
        }
        const top = [...perFranchise.values()].sort((a, b) => b.hours - a.hours)[0];
        const topCoverId = top ? [...top.topWork.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] : undefined;

        const READ: MediaType[] = ["manga", "light_novel", "book", "comic"];
        const mostRead = [...perWork.values()].filter((w) => READ.includes(w.work.type)).sort((a, b) => b.units - a.units)[0];
        const longestPlay = [...perWork.values()].filter((w) => w.work.type === "game").sort((a, b) => b.hours - a.hours)[0];
        const rated = events.filter((e) => e.ev.rating != null).sort((a, b) => b.ev.rating! - a.ev.rating!)[0];

        const completed = new Set(events.filter((e) => e.ev.status === "completed").map((e) => e.work.id)).size;
        const crossMedium = [...perFranchise.values()].filter((f) => f.byType.size >= 2).length;
        const plural = (type: MediaType, n: number) => CHIP_NOUNS[type][n === 1 ? 0 : 1];

        return {
          user: toUserSummary(user),
          year,
          totalHours: stats.totalHours,
          worksLogged: stats.worksLogged,
          mediums: stats.mediums.map((m) => ({ type: m.type, hours: m.hours })),
          topFranchise: top
            ? {
                slug: top.f.slug,
                name: top.f.name,
                cover: topCoverId ? toWorkSummary(perWork.get(topCoverId)!.work) : null,
                summary:
                  [...top.byType.entries()]
                    .map(([type, ids], i) => {
                      const phrase = `${VERBS[type]} ${ids.size} ${plural(type, ids.size)}`;
                      return i === 0 ? phrase.charAt(0).toUpperCase() + phrase.slice(1) : phrase;
                    })
                    .join(", ") + ".",
                chips: [...top.byType.entries()].map(([type, ids]) => ({ type, label: `${ids.size} ${plural(type, ids.size)}` })),
              }
            : null,
          mostRead: mostRead && mostRead.units > 0
            ? { title: mostRead.work.title, detail: `${mostRead.units} ${mostRead.work.progressUnit}${mostRead.units === 1 ? "" : "s"}` }
            : null,
          longestPlay: longestPlay && longestPlay.hours > 0
            ? { title: longestPlay.work.title, detail: `${round1(longestPlay.hours)} hours` }
            : null,
          topRated: rated ? { title: rated.work.title, detail: `★ ${round1(rated.ev.rating! / 20)}` } : null,
          taste: tasteType({
            mediums: stats.mediums,
            completed,
            started: stats.worksLogged,
            averageRating: stats.averageRating,
            crossMediumFranchises: crossMedium,
          }),
        };
      },
    );

    // Everything someone has logged, filterable by medium and status (their public profile; status
    // "planned" is their watchlist). Most recently changed first.
    app.get(
      "/users/:username/entries",
      {
        schema: {
          params: usernameParams,
          querystring: z.object({ medium: z.enum(MEDIA_TYPES).optional(), status: z.enum(ENTRY_STATUSES).optional() }),
        },
      },
      async (req, reply): Promise<LoggedWorkDto[] | undefined> => {
        const user = await findUser(req.params.username);
        if (!user) return reply.code(404).send({ error: "User not found" });
        const rows = await db
          .select({ entry: userEntries, work: works })
          .from(userEntries)
          .innerJoin(works, eq(works.id, userEntries.workId))
          .where(
            and(
              eq(userEntries.userId, user.id),
              req.query.medium ? eq(works.type, req.query.medium) : undefined,
              req.query.status ? eq(userEntries.status, req.query.status) : undefined,
            ),
          )
          .orderBy(desc(userEntries.updatedAt))
          .limit(200);
        return rows.map((r) => ({ work: toWorkSummary(r.work), entry: toEntryDto(r.entry) }));
      },
    );

    // Someone's lists, newest first, each with its first few works for the covers.
    app.get("/users/:username/lists", { schema: { params: usernameParams } }, async (req, reply): Promise<ListSummaryDto[] | undefined> => {
      const user = await findUser(req.params.username);
      if (!user) return reply.code(404).send({ error: "User not found" });
      const rows = await db.select().from(lists).where(eq(lists.userId, user.id)).orderBy(desc(lists.createdAt), desc(lists.id)).limit(100);
      const items = rows.length
        ? await db
            .select({ listId: listItems.listId, work: works })
            .from(listItems)
            .innerJoin(works, eq(works.id, listItems.workId))
            .where(inArray(listItems.listId, rows.map((l) => l.id)))
            .orderBy(asc(listItems.position))
        : [];
      return rows.map((l) => {
        const ws = items.filter((i) => i.listId === l.id);
        return {
          id: l.id,
          title: l.title,
          description: l.description,
          createdAt: l.createdAt.toISOString(),
          itemCount: ws.length,
          works: ws.slice(0, 4).map((i) => toWorkSummary(i.work)),
        };
      });
    });

    async function people(ids: string[], viewerId: string | null): Promise<(UserSummary & { followedByMe: boolean })[]> {
      if (!ids.length) return [];
      const [rows, mine] = await Promise.all([
        db.select().from(users).where(inArray(users.id, ids)),
        viewerId
          ? db.select({ id: follows.followeeId }).from(follows).where(and(eq(follows.followerId, viewerId), inArray(follows.followeeId, ids)))
          : [],
      ]);
      const followed = new Set(mine.map((m) => m.id));
      return rows
        .map((u) => ({ ...toUserSummary(u), followedByMe: followed.has(u.id) }))
        .sort((a, b) => a.username.localeCompare(b.username));
    }

    app.get("/users/:username/followers", { schema: { params: usernameParams } }, async (req, reply) => {
      const user = await findUser(req.params.username);
      if (!user) return reply.code(404).send({ error: "User not found" });
      const rows = await db.select({ id: follows.followerId }).from(follows).where(eq(follows.followeeId, user.id));
      return people(rows.map((r) => r.id), req.userId);
    });

    app.get("/users/:username/following", { schema: { params: usernameParams } }, async (req, reply) => {
      const user = await findUser(req.params.username);
      if (!user) return reply.code(404).send({ error: "User not found" });
      const rows = await db.select({ id: follows.followeeId }).from(follows).where(eq(follows.followerId, user.id));
      return people(rows.map((r) => r.id), req.userId);
    });

    const followerCount = async (userId: string) =>
      (await db.select({ n: count() }).from(follows).where(eq(follows.followeeId, userId)))[0]?.n ?? 0;

    app.put("/users/:username/follow", { schema: { params: usernameParams } }, async (req, reply) => {
      const me = requireUser(req, reply);
      if (!me) return;
      const user = await findUser(req.params.username);
      if (!user) return reply.code(404).send({ error: "User not found" });
      if (user.id === me) return reply.code(400).send({ error: "You can't follow yourself" });
      await db.insert(follows).values({ followerId: me, followeeId: user.id }).onConflictDoNothing();
      return { followers: await followerCount(user.id) };
    });

    app.delete("/users/:username/follow", { schema: { params: usernameParams } }, async (req, reply) => {
      const me = requireUser(req, reply);
      if (!me) return;
      const user = await findUser(req.params.username);
      if (!user) return reply.code(404).send({ error: "User not found" });
      await db.delete(follows).where(and(eq(follows.followerId, me), eq(follows.followeeId, user.id)));
      return { followers: await followerCount(user.id) };
    });

    // Compare taste: works you both logged, how close your ratings are, and what they loved that you haven't tried.
    app.get("/users/:username/compare", { schema: { params: usernameParams } }, async (req, reply): Promise<CompareDto | undefined> => {
      const me = requireUser(req, reply);
      if (!me) return;
      const them = await findUser(req.params.username);
      if (!them) return reply.code(404).send({ error: "User not found" });
      const [mine, theirs] = await Promise.all([
        db.select().from(userEntries).where(eq(userEntries.userId, me)),
        db.select({ entry: userEntries, work: works }).from(userEntries).innerJoin(works, eq(works.id, userEntries.workId)).where(eq(userEntries.userId, them.id)),
      ]);
      const myByWork = new Map(mine.map((e) => [e.workId, e]));
      const both = theirs.filter((t) => myByWork.has(t.work.id));
      const rated = both.filter((b) => b.entry.rating != null && myByWork.get(b.work.id)!.rating != null);
      const meanDiff = rated.length
        ? rated.reduce((s, b) => s + Math.abs(b.entry.rating! - myByWork.get(b.work.id)!.rating!), 0) / rated.length
        : null;
      return {
        them: toUserSummary(them),
        inCommon: both.length,
        agreement: meanDiff == null ? null : Math.max(0, Math.round(100 - meanDiff)),
        both: both
          .map((b) => ({ work: toWorkSummary(b.work), mine: myByWork.get(b.work.id)!.rating, theirs: b.entry.rating }))
          .sort((a, b) => Math.abs((b.mine ?? 50) - (b.theirs ?? 50)) - Math.abs((a.mine ?? 50) - (a.theirs ?? 50))),
        onlyThem: theirs
          .filter((t) => !myByWork.has(t.work.id) && (t.entry.rating ?? 0) >= 80)
          .sort((a, b) => (b.entry.rating ?? 0) - (a.entry.rating ?? 0))
          .slice(0, 8)
          .map((t) => toWorkSummary(t.work)),
      };
    });
  };
