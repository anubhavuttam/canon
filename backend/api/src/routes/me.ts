import { and, asc, count, desc, eq, gte, inArray, isNotNull, ne, notInArray } from "drizzle-orm";
import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  createListInput,
  followFranchiseInput,
  orderProgress,
  pickOrder,
  setFavouritesInput,
  updateMeInput,
  type CreateListInput,
  type FranchiseUpdateDto,
  type ListDto,
  type MeDto,
  type PersonDto,
  type UpNextCard,
} from "@canon/core";
import {
  authAccounts,
  follows,
  franchiseFollows,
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
import { feedAction, loadSteps, toEntryDto, toUserSummary, toWorkSummary } from "../mappers";

const slugParams = z.object({ slug: z.string().min(1) });
const listIdParams = z.object({ id: z.string().uuid() });

export const meRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    const loadMe = async (userId: string): Promise<MeDto | null> => {
      const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!u) return null;
      const favs = await db
        .select({ work: works })
        .from(userFavourites)
        .innerJoin(works, eq(works.id, userFavourites.workId))
        .where(eq(userFavourites.userId, userId))
        .orderBy(asc(userFavourites.position));
      const [credential] = await db
        .select({ id: authAccounts.id })
        .from(authAccounts)
        .where(and(eq(authAccounts.userId, userId), eq(authAccounts.providerId, "credential"), isNotNull(authAccounts.password)))
        .limit(1);
      return {
        ...toUserSummary(u),
        bio: u.bio,
        role: u.role,
        spoilerSafe: u.spoilerSafe,
        ratingScale: u.ratingScale,
        favourites: favs.map((f) => toWorkSummary(f.work)),
        hasPassword: Boolean(credential),
      };
    };

    app.get("/me", async (req, reply): Promise<MeDto | undefined> => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      return (await loadMe(userId)) ?? reply.code(401).send({ error: "Sign in required" });
    });

    app.patch("/me", { schema: { body: updateMeInput } }, async (req, reply): Promise<MeDto | undefined> => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      const { displayName, spoilerSafe, bio, ratingScale } = req.body;
      const changes = {
        ...(displayName !== undefined && { displayName }),
        ...(spoilerSafe !== undefined && { spoilerSafe }),
        ...(bio !== undefined && { bio: bio || null }),
        ...(ratingScale !== undefined && { ratingScale }),
      };
      if (Object.keys(changes).length) await db.update(users).set(changes).where(eq(users.id, userId));
      return (await loadMe(userId)) ?? undefined;
    });

    app.put(
      "/me/franchises/:slug/follow",
      { schema: { params: slugParams, body: followFranchiseInput } },
      async (req, reply) => {
        const userId = requireUser(req, reply);
        if (!userId) return;
        const [franchise] = await db
          .select({ id: franchises.id })
          .from(franchises)
          .where(eq(franchises.slug, req.params.slug))
          .limit(1);
        if (!franchise) return reply.code(404).send({ error: "Franchise not found" });
        const preferredOrder = req.body.preferredOrder;
        const [saved] = await db
          .insert(franchiseFollows)
          .values({ userId, franchiseId: franchise.id, preferredOrder: preferredOrder ?? null })
          .onConflictDoUpdate({
            target: [franchiseFollows.userId, franchiseFollows.franchiseId],
            // Following again without a preference keeps the one already chosen.
            set: preferredOrder !== undefined ? { preferredOrder } : { userId },
          })
          .returning({ preferredOrder: franchiseFollows.preferredOrder });
        return { preferredOrder: saved!.preferredOrder };
      },
    );

    app.delete("/me/franchises/:slug/follow", { schema: { params: slugParams } }, async (req, reply) => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      const [franchise] = await db
        .select({ id: franchises.id })
        .from(franchises)
        .where(eq(franchises.slug, req.params.slug))
        .limit(1);
      if (!franchise) return reply.code(404).send({ error: "Franchise not found" });
      await db
        .delete(franchiseFollows)
        .where(and(eq(franchiseFollows.userId, userId), eq(franchiseFollows.franchiseId, franchise.id)));
      return reply.code(204).send();
    });

    // Home screen: the next unfinished work, in the order the user chose, for every franchise
    // they follow. A fixed number of queries however many franchises they follow.
    app.get("/me/up-next", async (req, reply): Promise<UpNextCard[] | undefined> => {
      const userId = requireUser(req, reply);
      if (!userId) return;

      const followed = await db
        .select({ franchise: franchises, preferredOrder: franchiseFollows.preferredOrder })
        .from(franchiseFollows)
        .innerJoin(franchises, eq(franchises.id, franchiseFollows.franchiseId))
        .where(eq(franchiseFollows.userId, userId));
      if (!followed.length) return [];

      const orders = await db
        .select()
        .from(viewingOrders)
        .where(
          and(
            inArray(
              viewingOrders.franchiseId,
              followed.map((f) => f.franchise.id),
            ),
            eq(viewingOrders.status, "published"),
          ),
        );

      const chosen = followed.flatMap((f) => {
        const available = orders.filter((o) => o.franchiseId === f.franchise.id);
        const kind = pickOrder(
          available.map((o) => o.kind),
          null,
          f.preferredOrder,
        );
        const order = available.find((o) => o.kind === kind);
        return order ? [{ franchise: f.franchise, order }] : [];
      });

      const stepsByOrder = await loadSteps(
        db,
        chosen.map((c) => c.order.id),
      );
      const workIds = [...new Set([...stepsByOrder.values()].flat().map((s) => s.work.id))];
      const entries = workIds.length
        ? await db
            .select()
            .from(userEntries)
            .where(and(eq(userEntries.userId, userId), inArray(userEntries.workId, workIds)))
        : [];
      const entryByWork = new Map(entries.map((e) => [e.workId, e]));

      const cards = chosen.map(({ franchise, order }) => {
        const steps = stepsByOrder.get(order.id) ?? [];
        const p = orderProgress(
          steps.map((s) => s.work),
          entries,
        );
        const nextStep = p.nextIndex != null ? steps[p.nextIndex] : undefined;
        const nextEntry = nextStep ? entryByWork.get(nextStep.work.id) : undefined;
        // Most recent activity in this franchise, for sorting.
        const lastActive = Math.max(0, ...steps.map((s) => entryByWork.get(s.work.id)?.updatedAt.getTime() ?? 0));
        const card: UpNextCard = {
          franchise: { id: franchise.id, slug: franchise.slug, name: franchise.name },
          order: { kind: order.kind, title: order.title },
          done: p.done,
          total: p.total,
          next: nextStep
            ? {
                position: nextStep.step.position,
                work: toWorkSummary(nextStep.work),
                entry: nextEntry ? toEntryDto(nextEntry) : null,
              }
            : null,
        };
        return { card, lastActive };
      });

      // Unfinished franchises first, most recently active first.
      cards.sort(
        (a, b) =>
          Number(a.card.next === null) - Number(b.card.next === null) ||
          b.lastActive - a.lastActive ||
          a.card.franchise.name.localeCompare(b.card.franchise.name),
      );
      return cards.map((c) => c.card);
    });

    // Favourite four: works the user has logged, in order.
    app.put("/me/favourites", { schema: { body: setFavouritesInput } }, async (req, reply): Promise<MeDto | undefined> => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      const ids = req.body.workIds;
      if (new Set(ids).size !== ids.length) return reply.code(400).send({ error: "Pick four different works" });
      if (ids.length) {
        const logged = await db
          .select({ id: userEntries.workId })
          .from(userEntries)
          .where(and(eq(userEntries.userId, userId), inArray(userEntries.workId, ids)));
        if (logged.length !== ids.length) return reply.code(400).send({ error: "Favourites must be works you've logged" });
      }
      await db.transaction(async (tx) => {
        await tx.delete(userFavourites).where(eq(userFavourites.userId, userId));
        if (ids.length) await tx.insert(userFavourites).values(ids.map((workId, position) => ({ userId, position, workId })));
      });
      return (await loadMe(userId)) ?? undefined;
    });

    // People with your taste: not yet followed, ranked by works in common.
    app.get("/me/suggestions", async (req, reply): Promise<PersonDto[] | undefined> => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      const mine = await db.select().from(userEntries).where(eq(userEntries.userId, userId));
      if (!mine.length) return [];
      const myByWork = new Map(mine.map((e) => [e.workId, e]));
      const followed = db.select({ id: follows.followeeId }).from(follows).where(eq(follows.followerId, userId));
      const others = await db
        .select({ entry: userEntries, user: users })
        .from(userEntries)
        .innerJoin(users, eq(users.id, userEntries.userId))
        .where(
          and(
            inArray(userEntries.workId, [...myByWork.keys()]),
            ne(userEntries.userId, userId),
            notInArray(userEntries.userId, followed),
          ),
        );
      const myTypes = new Map((await db.select({ id: works.id, type: works.type }).from(works).where(inArray(works.id, [...myByWork.keys()]))).map((w) => [w.id, w.type]));
      type Acc = { user: (typeof others)[number]["user"]; common: number; diffs: number[]; doneByType: Map<string, number> };
      const byUser = new Map<string, Acc>();
      for (const o of others) {
        const b: Acc = byUser.get(o.user.id) ?? { user: o.user, common: 0, diffs: [], doneByType: new Map<string, number>() };
        const m = myByWork.get(o.entry.workId)!;
        b.common++;
        if (o.entry.rating != null && m.rating != null) b.diffs.push(Math.abs(o.entry.rating - m.rating));
        if (o.entry.status === "completed" && m.status === "completed") {
          const t = myTypes.get(o.entry.workId)!;
          b.doneByType.set(t, (b.doneByType.get(t) ?? 0) + 1);
        }
        byUser.set(o.user.id, b);
      }
      const NOUN: Record<string, [string, string]> = {
        anime: ["anime", "anime"], manga: ["manga", "manga"], light_novel: ["light novel", "light novels"], game: ["game", "games"],
        movie: ["film", "films"], show: ["series", "series"], book: ["book", "books"], comic: ["comic", "comics"],
      };
      return [...byUser.values()]
        .sort((a, b) => b.common - a.common)
        .slice(0, 3)
        .map((b) => {
          const meanDiff = b.diffs.length ? b.diffs.reduce((x, y) => x + y, 0) / b.diffs.length : null;
          const [topType, topDone] = [...b.doneByType.entries()].sort((x, y) => y[1] - x[1])[0] ?? [null, 0];
          const why =
            meanDiff != null && meanDiff <= 5 && b.diffs.length >= 4
              ? "Rates like you do"
              : topType && topDone >= 2
                ? `Also finished ${topDone} of your ${NOUN[topType]![1]}`
                : `${b.common} ${b.common === 1 ? "work" : "works"} in common`;
          return { ...toUserSummary(b.user), followedByMe: false, why };
        });
    });

    // One line per followed franchise: what people you follow did there this fortnight, else your progress.
    app.get("/me/franchise-updates", async (req, reply): Promise<FranchiseUpdateDto[] | undefined> => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      const followed = await db
        .select({ franchise: franchises })
        .from(franchiseFollows)
        .innerJoin(franchises, eq(franchises.id, franchiseFollows.franchiseId))
        .where(eq(franchiseFollows.userId, userId));
      if (!followed.length) return [];
      const since = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10);
      const followees = db.select({ id: follows.followeeId }).from(follows).where(eq(follows.followerId, userId));
      const activity = await db
        .select({ ev: logEvents, work: works, user: users, franchiseId: franchiseWorks.franchiseId })
        .from(logEvents)
        .innerJoin(works, eq(works.id, logEvents.workId))
        .innerJoin(users, eq(users.id, logEvents.userId))
        .innerJoin(franchiseWorks, eq(franchiseWorks.workId, logEvents.workId))
        .where(
          and(
            inArray(franchiseWorks.franchiseId, followed.map((f) => f.franchise.id)),
            inArray(logEvents.userId, followees),
            eq(logEvents.shared, true),
            gte(logEvents.loggedOn, since),
          ),
        )
        .orderBy(desc(logEvents.createdAt));
      // Works per franchise and medium: the total, and the main medium to style a quiet franchise by.
      const counts = await db
        .select({ franchiseId: franchiseWorks.franchiseId, type: works.type, n: count() })
        .from(franchiseWorks)
        .innerJoin(works, eq(works.id, franchiseWorks.workId))
        .where(inArray(franchiseWorks.franchiseId, followed.map((f) => f.franchise.id)))
        .groupBy(franchiseWorks.franchiseId, works.type);
      return followed.map(({ franchise }) => {
        const recent = activity.filter((a) => a.franchiseId === franchise.id);
        const people = new Set(recent.map((r) => r.user.id)).size;
        const latest = recent[0];
        if (latest) {
          const facts = { ...latest.ev, review: latest.ev.review };
          return {
            franchise: { slug: franchise.slug, name: franchise.name },
            medium: latest.work.type,
            title: `${franchise.name} · ${people} ${people === 1 ? "person" : "people"} you follow logged it lately`,
            detail: `${latest.user.displayName ?? latest.user.username} ${feedAction(latest.work, facts)} ${latest.work.title}`,
          };
        }
        const byType = counts.filter((c) => c.franchiseId === franchise.id).sort((a, b) => b.n - a.n || a.type.localeCompare(b.type));
        const n = byType.reduce((s, c) => s + c.n, 0);
        return {
          franchise: { slug: franchise.slug, name: franchise.name },
          medium: byType[0]?.type ?? "show",
          title: `${franchise.name} · ${n} works`,
          detail: "Quiet this fortnight. Your progress is on the franchise page.",
        };
      });
    });

    // Lists: title, optional description, and works in the order given (duplicates dropped).
    // Saving replaces the whole list, so the editor sends everything each time.
    async function saveList(userId: string, input: CreateListInput, listId?: string): Promise<ListDto | "unknown-work" | null> {
      const ids = [...new Set(input.workIds)];
      const found = ids.length ? await db.select().from(works).where(inArray(works.id, ids)) : [];
      if (found.length !== ids.length) return "unknown-work";
      const values = { title: input.title, description: input.description || null };
      const list = await db.transaction(async (tx) => {
        let l: typeof lists.$inferSelect | undefined;
        if (listId) {
          [l] = await tx
            .update(lists)
            .set(values)
            .where(and(eq(lists.id, listId), eq(lists.userId, userId)))
            .returning();
          if (!l) return null;
          await tx.delete(listItems).where(eq(listItems.listId, l.id));
        } else {
          [l] = await tx.insert(lists).values({ userId, ...values }).returning();
        }
        if (ids.length) await tx.insert(listItems).values(ids.map((workId, position) => ({ listId: l!.id, workId, position })));
        return l!;
      });
      if (!list) return null;
      const [owner] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      const byId = new Map(found.map((w) => [w.id, w]));
      return {
        id: list.id,
        title: list.title,
        description: list.description,
        owner: toUserSummary(owner!),
        createdAt: list.createdAt.toISOString(),
        works: ids.map((id) => toWorkSummary(byId.get(id)!)),
      };
    }

    app.post("/me/lists", { schema: { body: createListInput } }, async (req, reply): Promise<ListDto | undefined> => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      const list = await saveList(userId, req.body);
      if (list === "unknown-work") return reply.code(400).send({ error: "Unknown work" });
      return list!;
    });

    app.put(
      "/me/lists/:id",
      { schema: { params: listIdParams, body: createListInput } },
      async (req, reply): Promise<ListDto | undefined> => {
        const userId = requireUser(req, reply);
        if (!userId) return;
        const list = await saveList(userId, req.body, req.params.id);
        if (list === "unknown-work") return reply.code(400).send({ error: "Unknown work" });
        if (!list) return reply.code(404).send({ error: "Not one of your lists" });
        return list;
      },
    );

    app.delete("/me/lists/:id", { schema: { params: listIdParams } }, async (req, reply) => {
      const userId = requireUser(req, reply);
      if (!userId) return;
      const deleted = await db
        .delete(lists)
        .where(and(eq(lists.id, req.params.id), eq(lists.userId, userId)))
        .returning({ id: lists.id });
      if (!deleted.length) return reply.code(404).send({ error: "Not one of your lists" });
      return reply.code(204).send();
    });
  };
