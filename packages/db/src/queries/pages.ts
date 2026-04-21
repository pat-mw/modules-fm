import { and, asc, eq } from 'drizzle-orm';
import { db } from '../client';
import { pageBlocks, pages } from '../schema/core';
import type { Page, PageBlock } from '../types';

/**
 * Fetch a single page by (tenantId, slug) together with its blocks, ordered
 * by `position`. Used by the builder page renderer in apps/web.
 *
 * Tenant scoping: the `tenantId` filter on `pages` is the only path in —
 * blocks are joined via `pages.id`, so there's no way for another tenant's
 * blocks to leak in.
 */
export async function getPageWithBlocks(
  tenantId: string,
  slug: string,
): Promise<(Page & { blocks: PageBlock[] }) | null> {
  const [page] = await db
    .select()
    .from(pages)
    .where(and(eq(pages.tenantId, tenantId), eq(pages.slug, slug)))
    .limit(1);

  if (!page) return null;

  const blocks = await db
    .select()
    .from(pageBlocks)
    .where(eq(pageBlocks.pageId, page.id))
    .orderBy(asc(pageBlocks.position));

  return { ...page, blocks };
}
