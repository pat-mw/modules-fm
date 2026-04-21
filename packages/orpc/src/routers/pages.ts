/**
 * `pages` router — artist-built page CRUD.
 *
 * `list` and `get` are real (the builder UI needs them immediately).
 * Mutations are stubbed; they'll land alongside the builder chrome in
 * apps/web.
 */

import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { pages, pageStatus } from '@modules-fm/db/schema/core';
import { getPageWithBlocks } from '@modules-fm/db/queries';

import { tenantProcedure } from '../procedures.js';
import { notFound, notImplemented } from '../errors.js';

const pageStatusValues = pageStatus.enumValues;

export const pagesRouter = {
  /** All pages for the current tenant, newest first. */
  list: tenantProcedure.handler(async ({ context }) => {
    const rows = await context.db
      .select()
      .from(pages)
      .where(eq(pages.tenantId, context.tenant.id));
    return rows;
  }),

  /** Single page + its blocks, scoped to the current tenant. */
  get: tenantProcedure
    .input(z.object({ slug: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      const page = await getPageWithBlocks(context.tenant.id, input.slug);
      if (!page) throw notFound(`Page "${input.slug}" not found`);
      return page;
    }),

  create: tenantProcedure
    .input(
      z.object({
        slug: z.string().min(1).max(80),
        title: z.string().min(1).max(200),
      }),
    )
    .handler(async () => {
      throw notImplemented('pages.create — lands with the builder UI');
    }),

  update: tenantProcedure
    .input(
      z.object({
        pageId: z.string().uuid(),
        title: z.string().min(1).max(200).optional(),
        seo: z.record(z.unknown()).nullable().optional(),
      }),
    )
    .handler(async () => {
      throw notImplemented('pages.update');
    }),

  publish: tenantProcedure
    .input(z.object({ pageId: z.string().uuid() }))
    .handler(async () => {
      throw notImplemented('pages.publish');
    }),

  unpublish: tenantProcedure
    .input(z.object({ pageId: z.string().uuid() }))
    .handler(async () => {
      throw notImplemented('pages.unpublish');
    }),

  delete: tenantProcedure
    .input(z.object({ pageId: z.string().uuid() }))
    .handler(async () => {
      throw notImplemented('pages.delete');
    }),

  /** Statuses enum surfaced for client-side UI dropdowns. */
  statuses: tenantProcedure.handler(async () => {
    return pageStatusValues;
  }),
};
