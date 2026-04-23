'use server';

import { headers as nextHeaders } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import { requireUser } from '@modules-fm/auth/server';
import { ORPCError } from '@modules-fm/orpc';
import { createServerCaller } from '@modules-fm/orpc/client/server';
import { getModule } from '@modules-fm/modules/registry';

/**
 * Server actions for the page builder.
 *
 * Each action follows the established tenant-header pattern from
 * `domains/_actions.ts` — re-resolve the signed-in user's primary
 * tenant per call (single-tenant convention from bootstrap update_17)
 * and hand a tenant-scoped oRPC caller to the action body.
 *
 * Block `config` is validated against the MODULE_REGISTRY schema HERE
 * (the app layer has registry access; orpc doesn't — see the comment
 * in `packages/orpc/src/routers/pageBlocks.ts`). Invalid configs fail
 * before they ever reach the DB.
 */

async function callerForTenant() {
  await requireUser('/login');
  const incoming = await nextHeaders();
  const pre = await createServerCaller(incoming);
  const rows = await pre.tenants.listMine();
  const first = rows[0];
  if (!first) {
    throw new Error(
      'No tenant found for signed-in user. Seed a tenant or add a `tenant_members` row.',
    );
  }
  const outgoing = new Headers(incoming);
  outgoing.set('x-tenant-id', first.tenant.id);
  return createServerCaller(outgoing);
}

/**
 * Validate a block's config against its `MODULE_REGISTRY` Zod schema
 * before calling the oRPC procedure. `orpc` can't do this itself — it
 * can't import `@modules-fm/modules` without reversing the dep graph.
 */
function validateBlockConfig(
  moduleSlug: string,
  blockSlug: string,
  config: unknown,
): Record<string, unknown> {
  const mod = getModule(moduleSlug);
  if (!mod) {
    throw new Error(`Module "${moduleSlug}" not found in registry`);
  }
  const def = mod.blocks?.[blockSlug];
  if (!def) {
    throw new Error(
      `Module "${moduleSlug}" has no block "${blockSlug}" in registry`,
    );
  }
  const parsed = def.schema.safeParse(config);
  if (!parsed.success) {
    throw new Error(
      `Invalid config for ${moduleSlug}/${blockSlug}: ${parsed.error.message}`,
    );
  }
  return parsed.data as Record<string, unknown>;
}

export type BlockRow = {
  id: string;
  pageId: string;
  moduleSlug: string;
  blockSlug: string;
  moduleVersion: number;
  position: number;
  config: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Add a block at the end of a page. Server resolves `moduleVersion`
 * and position; callers hand in the block identity + starting config.
 * For palette "click-to-add" the caller can hand the block's `default`
 * config straight through.
 */
export async function createBlock(input: {
  pageId: string;
  moduleSlug: string;
  blockSlug: string;
  config: Record<string, unknown>;
  position?: number;
}): Promise<BlockRow> {
  const config = validateBlockConfig(
    input.moduleSlug,
    input.blockSlug,
    input.config,
  );
  const caller = await callerForTenant();
  const row = await caller.pageBlocks.create({
    pageId: input.pageId,
    moduleSlug: input.moduleSlug,
    blockSlug: input.blockSlug,
    config,
    position: input.position,
  });
  return row as BlockRow;
}

/** Patch a block's config. */
export async function updateBlock(input: {
  blockId: string;
  moduleSlug: string;
  blockSlug: string;
  config: Record<string, unknown>;
}): Promise<BlockRow> {
  const config = validateBlockConfig(
    input.moduleSlug,
    input.blockSlug,
    input.config,
  );
  const caller = await callerForTenant();
  const row = await caller.pageBlocks.update({
    blockId: input.blockId,
    config,
  });
  return row as BlockRow;
}

export async function removeBlock(blockId: string): Promise<void> {
  const caller = await callerForTenant();
  await caller.pageBlocks.remove({ blockId });
}

export async function reorderBlocks(
  pageId: string,
  orderedIds: string[],
): Promise<void> {
  const caller = await callerForTenant();
  await caller.pageBlocks.reorder({ pageId, orderedIds });
}

export type UpdatePageMetaResult =
  | { ok: true; page: { id: string; slug: string; title: string } }
  | { ok: false; error: string };

export async function updatePageMeta(input: {
  pageId: string;
  title?: string;
  slug?: string;
}): Promise<UpdatePageMetaResult> {
  const caller = await callerForTenant();
  try {
    const row = await caller.pages.update(input);
    revalidatePath(`/dashboard/pages/${input.pageId}`);
    revalidatePath('/dashboard/pages');
    return {
      ok: true,
      page: { id: row.id, slug: row.slug, title: row.title },
    };
  } catch (err) {
    if (err instanceof ORPCError) {
      return { ok: false, error: err.message };
    }
    throw err;
  }
}

export async function publishPage(pageId: string): Promise<void> {
  const caller = await callerForTenant();
  await caller.pages.publish({ pageId });
  revalidatePath(`/dashboard/pages/${pageId}`);
  revalidatePath('/dashboard/pages');
}

export async function unpublishPage(pageId: string): Promise<void> {
  const caller = await callerForTenant();
  await caller.pages.unpublish({ pageId });
  revalidatePath(`/dashboard/pages/${pageId}`);
  revalidatePath('/dashboard/pages');
}

/**
 * Delete the page from the builder. Redirects out to the list after
 * a successful delete — the builder URL is no longer valid.
 */
export async function deletePageFromBuilder(pageId: string): Promise<void> {
  const caller = await callerForTenant();
  await caller.pages.delete({ pageId });
  revalidatePath('/dashboard/pages');
  redirect('/dashboard/pages');
}
