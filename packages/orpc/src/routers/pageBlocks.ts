/**
 * `pageBlocks` router — block instances on builder pages.
 *
 * Slice E replaces the former `upsert` stub with two discrete verbs
 * (`create` + `update`) and implements `reorder` + `remove`. The four
 * mutations are the **only** write path to `page_blocks`; this is the
 * seam point that the draft/publish follow-up slice will change in one
 * place (see `scratchpads/mvp-surfaces/update_06.md` §11 "Draft/publish
 * — seam for follow-up"). Server action names in apps/web describe the
 * domain event (`createBlock`, `updateBlock`, etc.) so their callers
 * don't need to change when the storage mechanism does.
 *
 * Config validation: block-config Zod schemas live in `@modules-fm/modules`
 * and can't be imported here without reversing the package dep graph.
 * The oRPC handler trusts `config` from tenant-authenticated callers and
 * delegates the Zod parse to the app boundary (apps/web/.../_actions.ts,
 * which has registry access). As a lightweight safety net the handler
 * still checks that the `(moduleSlug, blockSlug)` tuple exists in
 * `modules.blockSchemas` so nonsense slugs are rejected before they
 * land in the DB.
 *
 * Invalidation: if the parent page is `published`, every mutation busts
 * `tenant:<id>` via `invalidateTenantById`. Draft edits skip
 * invalidation — nothing public is rendering them.
 */

import { z } from 'zod';
import { and, asc, desc, eq, gte, sql } from 'drizzle-orm';
import {
  modules,
  pageBlocks,
  pages,
  tenantModules,
} from '@modules-fm/db/schema/core';
import { invalidateTenantById } from '@modules-fm/tenant';

import { tenantProcedure } from '../procedures';
import { badRequest, notFound } from '../errors';

const configSchema = z.record(z.unknown());

export const pageBlocksRouter = {
  /** All blocks on a given page, in render order. */
  listForPage: tenantProcedure
    .input(z.object({ pageId: z.string().uuid() }))
    .handler(async ({ context, input }) => {
      const [page] = await context.db
        .select({ id: pages.id })
        .from(pages)
        .where(
          and(eq(pages.id, input.pageId), eq(pages.tenantId, context.tenant.id)),
        )
        .limit(1);
      if (!page) throw notFound('Page not found in this tenant');

      const rows = await context.db
        .select()
        .from(pageBlocks)
        .where(eq(pageBlocks.pageId, input.pageId))
        .orderBy(asc(pageBlocks.position));
      return rows;
    }),

  /**
   * Insert a block at the end of a page (or at an explicit position).
   * Resolves `moduleVersion` server-side from the tenant's pin or the
   * catalog default. Validates slug-pair existence against
   * `modules.blockSchemas`. Config is trusted from the app boundary.
   */
  create: tenantProcedure
    .input(
      z.object({
        pageId: z.string().uuid(),
        moduleSlug: z.string().min(1),
        blockSlug: z.string().min(1),
        config: configSchema,
        position: z.number().int().nonnegative().optional(),
      }),
    )
    .handler(async ({ context, input }) => {
      const [page] = await context.db
        .select({ id: pages.id, status: pages.status })
        .from(pages)
        .where(
          and(eq(pages.id, input.pageId), eq(pages.tenantId, context.tenant.id)),
        )
        .limit(1);
      if (!page) throw notFound('Page not found in this tenant');

      const [catalogRow] = await context.db
        .select({
          version: modules.version,
          blockSchemas: modules.blockSchemas,
        })
        .from(modules)
        .where(eq(modules.slug, input.moduleSlug))
        .limit(1);
      if (!catalogRow) {
        throw notFound(`Module "${input.moduleSlug}" not found`);
      }
      if (
        !catalogRow.blockSchemas ||
        typeof catalogRow.blockSchemas !== 'object' ||
        !(input.blockSlug in catalogRow.blockSchemas)
      ) {
        throw badRequest(
          `Module "${input.moduleSlug}" has no block "${input.blockSlug}"`,
        );
      }

      const [pinRow] = await context.db
        .select({ pinnedVersion: tenantModules.pinnedVersion })
        .from(tenantModules)
        .where(
          and(
            eq(tenantModules.tenantId, context.tenant.id),
            eq(tenantModules.moduleSlug, input.moduleSlug),
          ),
        )
        .limit(1);
      const moduleVersion = pinRow?.pinnedVersion ?? catalogRow.version;

      // When an explicit position is supplied (e.g. "duplicate
      // immediately after the source"), atomically shift every block
      // at that position or later up by one before inserting, so the
      // `(pageId, position)` ordering stays dense and collision-free.
      // With no position, insert at end.
      const row = await context.db.transaction(async (tx) => {
        let position: number;
        if (typeof input.position === 'number') {
          position = input.position;
          await tx
            .update(pageBlocks)
            .set({
              position: sql`${pageBlocks.position} + 1`,
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(pageBlocks.pageId, input.pageId),
                gte(pageBlocks.position, position),
              ),
            );
        } else {
          const [last] = await tx
            .select({ position: pageBlocks.position })
            .from(pageBlocks)
            .where(eq(pageBlocks.pageId, input.pageId))
            .orderBy(desc(pageBlocks.position))
            .limit(1);
          position =
            typeof last?.position === 'number' ? last.position + 1 : 0;
        }

        const [inserted] = await tx
          .insert(pageBlocks)
          .values({
            pageId: input.pageId,
            moduleSlug: input.moduleSlug,
            blockSlug: input.blockSlug,
            moduleVersion,
            position,
            config: input.config,
          })
          .returning();
        if (!inserted) throw new Error('Failed to insert block');
        return inserted;
      });

      if (page.status === 'published') {
        invalidateTenantById(context.tenant.id);
      }
      return row;
    }),

  /**
   * Patch the config of an existing block. The block's `moduleVersion`
   * is NOT bumped here — version changes are a migration concern, not
   * an edit concern.
   */
  update: tenantProcedure
    .input(
      z.object({
        blockId: z.string().uuid(),
        config: configSchema,
      }),
    )
    .handler(async ({ context, input }) => {
      const [existing] = await context.db
        .select({
          id: pageBlocks.id,
          pageId: pageBlocks.pageId,
          pageStatus: pages.status,
        })
        .from(pageBlocks)
        .innerJoin(pages, eq(pages.id, pageBlocks.pageId))
        .where(
          and(
            eq(pageBlocks.id, input.blockId),
            eq(pages.tenantId, context.tenant.id),
          ),
        )
        .limit(1);
      if (!existing) throw notFound('Block not found in this tenant');

      const [row] = await context.db
        .update(pageBlocks)
        .set({ config: input.config, updatedAt: new Date() })
        .where(eq(pageBlocks.id, input.blockId))
        .returning();
      if (!row) throw new Error('Failed to update block');

      if (existing.pageStatus === 'published') {
        invalidateTenantById(context.tenant.id);
      }
      return row;
    }),

  /**
   * Reorder the blocks on a page. Accepts the full ordered id list;
   * missing or extra ids throw `BAD_REQUEST` so a stale client can't
   * truncate positions silently.
   */
  reorder: tenantProcedure
    .input(
      z.object({
        pageId: z.string().uuid(),
        orderedIds: z.array(z.string().uuid()).min(1),
      }),
    )
    .handler(async ({ context, input }) => {
      const [page] = await context.db
        .select({ id: pages.id, status: pages.status })
        .from(pages)
        .where(
          and(eq(pages.id, input.pageId), eq(pages.tenantId, context.tenant.id)),
        )
        .limit(1);
      if (!page) throw notFound('Page not found in this tenant');

      const existing = await context.db
        .select({ id: pageBlocks.id })
        .from(pageBlocks)
        .where(eq(pageBlocks.pageId, input.pageId));
      const existingIds = new Set(existing.map((r) => r.id));
      const providedIds = new Set(input.orderedIds);
      if (
        existingIds.size !== providedIds.size ||
        input.orderedIds.some((id) => !existingIds.has(id))
      ) {
        throw badRequest(
          'orderedIds must contain exactly the blocks currently on this page',
        );
      }

      await context.db.transaction(async (tx) => {
        // Two-phase shuffle to keep the UNIQUE(page_id, position) invariant
        // safe in schemas that add one (we don't have one today, but the
        // pattern is harmless and cheap). Bump every row's position to
        // large temp values first, then set the real indices.
        await Promise.all(
          input.orderedIds.map((id, i) =>
            tx
              .update(pageBlocks)
              .set({ position: 1_000_000 + i })
              .where(eq(pageBlocks.id, id)),
          ),
        );
        await Promise.all(
          input.orderedIds.map((id, i) =>
            tx
              .update(pageBlocks)
              .set({ position: i, updatedAt: new Date() })
              .where(eq(pageBlocks.id, id)),
          ),
        );
      });

      if (page.status === 'published') {
        invalidateTenantById(context.tenant.id);
      }

      const rows = await context.db
        .select()
        .from(pageBlocks)
        .where(eq(pageBlocks.pageId, input.pageId))
        .orderBy(asc(pageBlocks.position));
      return rows;
    }),

  /** Remove one block from its page. */
  remove: tenantProcedure
    .input(z.object({ blockId: z.string().uuid() }))
    .handler(async ({ context, input }) => {
      const [existing] = await context.db
        .select({
          id: pageBlocks.id,
          pageId: pageBlocks.pageId,
          pageStatus: pages.status,
        })
        .from(pageBlocks)
        .innerJoin(pages, eq(pages.id, pageBlocks.pageId))
        .where(
          and(
            eq(pageBlocks.id, input.blockId),
            eq(pages.tenantId, context.tenant.id),
          ),
        )
        .limit(1);
      if (!existing) throw notFound('Block not found in this tenant');

      await context.db.delete(pageBlocks).where(eq(pageBlocks.id, input.blockId));

      if (existing.pageStatus === 'published') {
        invalidateTenantById(context.tenant.id);
      }
      return { deletedId: input.blockId };
    }),
};
