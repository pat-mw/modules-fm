/**
 * `pageBlocks` router — block instances on builder pages.
 *
 * `listForPage` is real. upsert/reorder/remove are stubbed until the
 * builder's block palette lands in apps/web.
 */

import { z } from 'zod';
import { and, asc, eq } from 'drizzle-orm';
import { pageBlocks, pages } from '@modules-fm/db/schema/core';

import { tenantProcedure } from '../procedures.js';
import { notFound, notImplemented } from '../errors.js';

export const pageBlocksRouter = {
  /** All blocks on a given page, in render order. */
  listForPage: tenantProcedure
    .input(z.object({ pageId: z.string().uuid() }))
    .handler(async ({ context, input }) => {
      // Scope check: the page must belong to the current tenant.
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

  /** Insert or update a block. */
  upsert: tenantProcedure
    .input(
      z.object({
        blockId: z.string().uuid().optional(),
        pageId: z.string().uuid(),
        moduleSlug: z.string(),
        blockSlug: z.string(),
        moduleVersion: z.number().int().positive(),
        position: z.number().int().nonnegative(),
        config: z.record(z.unknown()),
      }),
    )
    .handler(async () => {
      throw notImplemented('pageBlocks.upsert');
    }),

  /** Reorder an array of blocks (pass the full ordered id list). */
  reorder: tenantProcedure
    .input(
      z.object({
        pageId: z.string().uuid(),
        orderedIds: z.array(z.string().uuid()).min(1),
      }),
    )
    .handler(async () => {
      throw notImplemented('pageBlocks.reorder');
    }),

  remove: tenantProcedure
    .input(z.object({ blockId: z.string().uuid() }))
    .handler(async () => {
      throw notImplemented('pageBlocks.remove');
    }),
};
