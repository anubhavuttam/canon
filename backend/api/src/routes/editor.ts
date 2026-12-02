import { and, asc, desc, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  ORDER_STATUSES,
  replaceOrderStepsInput,
  rollbackOrderInput,
  setFranchisePositionsInput,
  setOrderStatusInput,
  updateWorkDateInput,
  type EditorOrderDto,
  type FlaggedWorkDto,
  type OrderRevisionDto,
  type WorkSummary,
} from "@canon/core";
import {
  catalogueRevisions,
  drainOutbox,
  enqueue,
  franchises,
  franchiseWorks,
  rollbackOrder,
  saveOrderRevision,
  users,
  viewingOrderRevisions,
  viewingOrders,
  viewingOrderSteps,
  works,
  type Db,
  type OrderSnapshot,
} from "@canon/db";
import { requireEditor } from "../auth";
import { loadSteps, toOrderSummary, toWorkSummary } from "../mappers";

const idParams = z.object({ id: z.string().uuid() });

// Editor tools. Phase 1 editors approve or fix chronological drafts and fix catalogue data;
// every change is saved as a revision and can be rolled back. Release orders are generated
// from release dates, so editors change those through dates and same-day positions instead.
export const editorRoutes =
  (db: Db): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook("preHandler", async (req, reply) => {
      if (!requireEditor(req, reply)) return reply;
    });

    async function loadEditorOrders(where: ReturnType<typeof and>): Promise<EditorOrderDto[]> {
      const rows = await db
        .select({ order: viewingOrders, franchise: { slug: franchises.slug, name: franchises.name } })
        .from(viewingOrders)
        .innerJoin(franchises, eq(franchises.id, viewingOrders.franchiseId))
        .where(where)
        .orderBy(desc(viewingOrders.updatedAt))
        .limit(200);
      const steps = await loadSteps(
        db,
        rows.map((r) => r.order.id),
      );
      return rows.map(({ order, franchise }) => ({
        ...toOrderSummary(order),
        franchise,
        updatedAt: order.updatedAt.toISOString(),
        steps: (steps.get(order.id) ?? []).map((s) => ({
          position: s.step.position,
          work: toWorkSummary(s.work),
          note: s.step.note,
          placedBy: s.step.placedBy,
        })),
      }));
    }

    const loadOne = async (id: string) => (await loadEditorOrders(and(eq(viewingOrders.id, id))))[0];

    // Chronological orders (drafts first); release orders are generated, not edited.
    app.get(
      "/editor/orders",
      { schema: { querystring: z.object({ status: z.enum(ORDER_STATUSES).optional() }) } },
      async (req): Promise<EditorOrderDto[]> => {
        const orders = await loadEditorOrders(
          and(
            ne(viewingOrders.kind, "release"),
            req.query.status ? eq(viewingOrders.status, req.query.status) : undefined,
          ),
        );
        const rank = { draft: 0, hidden: 1, published: 2 } as const;
        return orders.sort((a, b) => rank[a.status] - rank[b.status]);
      },
    );

    app.put(
      "/editor/orders/:id/steps",
      { schema: { params: idParams, body: replaceOrderStepsInput } },
      async (req, reply): Promise<EditorOrderDto | undefined> => {
        const [order] = await db.select().from(viewingOrders).where(eq(viewingOrders.id, req.params.id)).limit(1);
        if (!order) return reply.code(404).send({ error: "Order not found" });
        if (order.kind === "release") {
          return reply.code(409).send({ error: "Release orders are generated from release dates; fix the dates instead" });
        }
        const workIds = req.body.steps.map((s) => s.workId);
        if (new Set(workIds).size !== workIds.length) {
          return reply.code(400).send({ error: "A work can appear only once in an order" });
        }
        const inFranchise = workIds.length
          ? await db
              .select({ workId: franchiseWorks.workId })
              .from(franchiseWorks)
              .where(and(eq(franchiseWorks.franchiseId, order.franchiseId), inArray(franchiseWorks.workId, workIds)))
          : [];
        if (inFranchise.length !== workIds.length) {
          return reply.code(400).send({ error: "Every step must be a work in this franchise" });
        }
        // Keep the original source of steps that stay; new ones are placed by an editor.
        const current = await db
          .select({ workId: viewingOrderSteps.workId, placedBy: viewingOrderSteps.placedBy })
          .from(viewingOrderSteps)
          .where(eq(viewingOrderSteps.orderId, order.id));
        const placedBy = new Map(current.map((s) => [s.workId, s.placedBy]));

        await db.transaction((tx) =>
          saveOrderRevision(
            tx,
            order.id,
            {
              steps: req.body.steps.map((s) => ({
                workId: s.workId,
                note: s.note ?? null,
                noteSpoiler: s.noteSpoiler ?? false,
                placedBy: placedBy.get(s.workId) ?? "editor",
              })),
            },
            req.userId,
            req.body.summary,
          ),
        );
        return loadOne(order.id);
      },
    );

    // Publishing a chronological draft is the editor approval that makes it live.
    app.post(
      "/editor/orders/:id/status",
      { schema: { params: idParams, body: setOrderStatusInput } },
      async (req, reply): Promise<EditorOrderDto | undefined> => {
        const [order] = await db.select().from(viewingOrders).where(eq(viewingOrders.id, req.params.id)).limit(1);
        if (!order) return reply.code(404).send({ error: "Order not found" });
        if (order.kind === "release") return reply.code(409).send({ error: "Release orders are always published" });
        const { status, summary } = req.body;
        const fallback = { published: "Approved and published", draft: "Moved back to draft", hidden: "Hidden" }[status];
        await db.transaction((tx) => saveOrderRevision(tx, order.id, { status }, req.userId, summary || fallback));
        return loadOne(order.id);
      },
    );

    app.get(
      "/editor/orders/:id/revisions",
      { schema: { params: idParams } },
      async (req): Promise<OrderRevisionDto[]> => {
        const rows = await db
          .select({ rev: viewingOrderRevisions, username: users.username })
          .from(viewingOrderRevisions)
          .leftJoin(users, eq(users.id, viewingOrderRevisions.authorId))
          .where(eq(viewingOrderRevisions.orderId, req.params.id))
          .orderBy(desc(viewingOrderRevisions.revision));
        return rows.map(({ rev, username }) => {
          const snap = rev.snapshot as OrderSnapshot;
          return {
            revision: rev.revision,
            summary: rev.summary,
            authorUsername: username,
            createdAt: rev.createdAt.toISOString(),
            stepCount: snap.steps.length,
            status: snap.status,
          };
        });
      },
    );

    app.post(
      "/editor/orders/:id/rollback",
      { schema: { params: idParams, body: rollbackOrderInput } },
      async (req, reply): Promise<EditorOrderDto | undefined> => {
        const [order] = await db.select().from(viewingOrders).where(eq(viewingOrders.id, req.params.id)).limit(1);
        if (!order) return reply.code(404).send({ error: "Order not found" });
        const revision = await db.transaction((tx) => rollbackOrder(tx, order.id, req.body.revision, req.userId));
        if (revision == null) return reply.code(404).send({ error: "Revision not found" });
        return loadOne(order.id);
      },
    );

    // Works whose release date is missing or only partly known (month or year).
    app.get("/editor/flagged-works", async (): Promise<FlaggedWorkDto[]> => {
      const rows = await db
        .select({ work: works, franchise: { slug: franchises.slug, name: franchises.name } })
        .from(works)
        .leftJoin(franchiseWorks, eq(franchiseWorks.workId, works.id))
        .leftJoin(franchises, eq(franchises.id, franchiseWorks.franchiseId))
        .where(or(isNull(works.releaseDate), ne(works.releaseDatePrecision, "day")))
        .orderBy(asc(works.title))
        .limit(500);
      const byWork = new Map<string, FlaggedWorkDto>();
      for (const { work, franchise } of rows) {
        const item =
          byWork.get(work.id) ??
          ({
            work: toWorkSummary(work),
            franchises: [],
            reason: work.releaseDate ? "partial_date" : "no_date",
          } satisfies FlaggedWorkDto);
        if (franchise?.slug) item.franchises.push({ slug: franchise.slug, name: franchise.name! });
        byWork.set(work.id, item);
      }
      return [...byWork.values()];
    });

    app.patch(
      "/editor/works/:id",
      { schema: { params: idParams, body: updateWorkDateInput } },
      async (req, reply): Promise<WorkSummary | undefined> => {
        const { releaseDate, releaseDatePrecision } = req.body;
        const saved = await db.transaction(async (tx) => {
          const [before] = await tx.select().from(works).where(eq(works.id, req.params.id)).for("update").limit(1);
          if (!before) return null;
          const [after] = await tx
            .update(works)
            .set({
              releaseDate,
              releaseDatePrecision,
              releaseYear: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
              updatedAt: new Date(),
            })
            .where(eq(works.id, before.id))
            .returning();
          await tx.insert(catalogueRevisions).values({
            entity: "work_release_date",
            entityId: before.id,
            before: { releaseDate: before.releaseDate, releaseDatePrecision: before.releaseDatePrecision },
            after: { releaseDate, releaseDatePrecision },
            authorId: req.userId,
          });
          const inFranchises = await tx
            .select({ franchiseId: franchiseWorks.franchiseId })
            .from(franchiseWorks)
            .where(eq(franchiseWorks.workId, before.id));
          for (const f of inFranchises) {
            await enqueue(tx, { type: "franchise.works_changed", payload: { franchiseId: f.franchiseId } });
          }
          return after!;
        });
        if (!saved) return reply.code(404).send({ error: "Work not found" });
        await drainOutbox(db);
        return toWorkSummary(saved);
      },
    );

    // Sets the tie-break order for works released on the same day (and undated works).
    app.put(
      "/editor/franchises/:slug/positions",
      { schema: { params: z.object({ slug: z.string().min(1) }), body: setFranchisePositionsInput } },
      async (req, reply) => {
        const [franchise] = await db
          .select({ id: franchises.id })
          .from(franchises)
          .where(eq(franchises.slug, req.params.slug))
          .limit(1);
        if (!franchise) return reply.code(404).send({ error: "Franchise not found" });
        const current = await db
          .select({ workId: franchiseWorks.workId, position: franchiseWorks.position })
          .from(franchiseWorks)
          .where(eq(franchiseWorks.franchiseId, franchise.id))
          .orderBy(asc(franchiseWorks.position));
        const ids = req.body.workIds;
        const same = ids.length === current.length && new Set(ids).size === ids.length && current.every((c) => ids.includes(c.workId));
        if (!same) return reply.code(400).send({ error: "List every work in the franchise exactly once" });

        await db.transaction(async (tx) => {
          for (const [position, workId] of ids.entries()) {
            await tx
              .update(franchiseWorks)
              .set({ position })
              .where(and(eq(franchiseWorks.franchiseId, franchise.id), eq(franchiseWorks.workId, workId)));
          }
          await tx.insert(catalogueRevisions).values({
            entity: "franchise_positions",
            entityId: franchise.id,
            before: current.map((c) => c.workId),
            after: ids,
            authorId: req.userId,
          });
          await enqueue(tx, { type: "franchise.works_changed", payload: { franchiseId: franchise.id } });
        });
        await drainOutbox(db);
        return reply.code(204).send();
      },
    );
  };
