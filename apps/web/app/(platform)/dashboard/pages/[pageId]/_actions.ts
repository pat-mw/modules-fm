'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import { RESERVED_MOUNT_PATHS } from '@modules-fm/modules/mount-paths';
import { ORPCError } from '@modules-fm/orpc';
import { callerForTenant } from '@modules-fm/orpc/caller-helpers';
import { getModule } from '@modules-fm/modules/registry';

/**
 * Server actions for the page builder.
 *
 * Each action uses the shared `callerForTenant` helper from
 * `@modules-fm/orpc/caller-helpers` (single-tenant convention from
 * bootstrap update_17). When a tenant-switcher lands, that one helper
 * changes and every action here picks it up.
 *
 * Block `config` is validated against the MODULE_REGISTRY schema HERE
 * (the app layer has registry access; orpc doesn't — see the comment
 * in `packages/orpc/src/routers/pageBlocks.ts`). Invalid configs fail
 * before they ever reach the DB.
 */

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
  // Slug-rename guard: same hard-reservation rule as `createPage`. The
  // orpc procedure can't import from `@modules-fm/modules` without
  // closing a dep cycle, so the mount-path half of the reserved-slug
  // check happens at this apps/web boundary.
  if (input.slug !== undefined) {
    if (RESERVED_MOUNT_PATHS.includes(`/${input.slug}`)) {
      return {
        ok: false,
        error: `/${input.slug} is reserved by a module's routes. Pick a different slug.`,
      };
    }
  }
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

export type CommitBlock = {
  id: string;
  moduleSlug: string;
  blockSlug: string;
  moduleVersion?: number;
  position: number;
  config: Record<string, unknown>;
};

export type CommitPageDraftPage = {
  id: string;
  slug: string;
  title: string;
  status: 'draft' | 'published';
  publishedAt: string | null;
  updatedAt: string;
};

export type CommitPageDraftResult =
  | { ok: true; page: CommitPageDraftPage; blocks: BlockRow[] }
  | { ok: false; error: string };

/**
 * Flush the builder's local-first draft to the server in one
 * transaction. Validates every block's config through MODULE_REGISTRY
 * at the app boundary (same rule as `createBlock` / `updateBlock`;
 * oRPC can't import the module registry without reversing the dep
 * graph) before forwarding to `pages.commit`.
 *
 * On success, `revalidatePath` kicks the pages list + builder route so
 * their server-side caches reflect the new canonical state.
 */
export async function commitPageDraft(input: {
  pageId: string;
  page: { title: string; slug: string; seo?: unknown };
  blocks: CommitBlock[];
}): Promise<CommitPageDraftResult> {
  const validatedBlocks = input.blocks.map((b) => ({
    ...b,
    config: validateBlockConfig(b.moduleSlug, b.blockSlug, b.config),
  }));
  const caller = await callerForTenant();
  try {
    const result = await caller.pages.commit({
      pageId: input.pageId,
      page: {
        title: input.page.title,
        slug: input.page.slug,
        seo:
          input.page.seo === undefined
            ? undefined
            : (input.page.seo as Record<string, unknown> | null),
      },
      blocks: validatedBlocks,
    });
    revalidatePath(`/dashboard/pages/${input.pageId}`);
    revalidatePath('/dashboard/pages');
    return {
      ok: true,
      page: {
        id: result.page.id,
        slug: result.page.slug,
        title: result.page.title,
        status: result.page.status,
        publishedAt: result.page.publishedAt
          ? result.page.publishedAt.toISOString()
          : null,
        updatedAt: result.page.updatedAt.toISOString(),
      },
      blocks: result.blocks.map((b) => ({
        id: b.id,
        pageId: b.pageId,
        moduleSlug: b.moduleSlug,
        blockSlug: b.blockSlug,
        moduleVersion: b.moduleVersion,
        position: b.position,
        config: b.config as Record<string, unknown>,
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
      })),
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
