'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import { RESERVED_MOUNT_PATHS } from '@modules-fm/modules/mount-paths';
import { ORPCError } from '@modules-fm/orpc';
import { callerForTenant } from '@modules-fm/orpc/caller-helpers';

/**
 * Reserved-mount-path validation: a tenant page slug whose URL would
 * collide with any module's mountPath gets a clear error before the
 * round-trip. Hard-reservation (rejects regardless of which modules
 * the tenant has enabled) so the artist can never lose a page by
 * later toggling a module on. The full reserved set is the union
 * of `RESERVED_SUBDOMAINS` (checked server-side in `pages.ts` ::
 * `assertSlugAllowed`) and `RESERVED_MOUNT_PATHS` (checked here);
 * `pages.ts` couldn't reach the mount-paths array without closing a
 * module → orpc → module dep cycle, so the layered check happens at
 * the apps/web boundary.
 */
function reservedMountPathError(slug: string): string | null {
  if (RESERVED_MOUNT_PATHS.includes(`/${slug}`)) {
    return `/${slug} is reserved by a module's routes. Pick a different slug.`;
  }
  return null;
}

/**
 * Server actions for the `/dashboard/pages` list: create + delete.
 *
 * Builder-side actions (per-block mutations, publish/unpublish, etc.)
 * live in `pages/[pageId]/_actions.ts` so the two surfaces don't fight
 * over shared plumbing + the revalidate-path targets stay obvious at
 * the call site. The single-tenant convention + `x-tenant-id` plumbing
 * lives in `@modules-fm/orpc/caller-helpers` — swap that one file when
 * a tenant switcher lands.
 */

export type CreatePageResult =
  | { ok: true; pageId: string }
  | { ok: false; error: string };

/**
 * Create a new draft page. On success, redirects to the builder for the
 * new page. On validation/conflict errors, returns a structured result
 * so the dialog can show the message inline without a full-page reload.
 *
 * Using an explicit Result type rather than `throw` + error-boundary
 * because the dialog needs to keep its form state intact on error —
 * an error boundary unmounts the form.
 */
export async function createPage(input: {
  slug: string;
  title: string;
}): Promise<CreatePageResult> {
  const reservedError = reservedMountPathError(input.slug);
  if (reservedError) return { ok: false, error: reservedError };
  const caller = await callerForTenant();
  let pageId: string;
  try {
    const row = await caller.pages.create(input);
    pageId = row.id;
  } catch (err) {
    if (err instanceof ORPCError) {
      return { ok: false, error: err.message };
    }
    throw err;
  }
  revalidatePath('/dashboard/pages');
  // `redirect` must live outside the try/catch — it throws internally.
  redirect(`/dashboard/pages/${pageId}`);
}

export async function deletePage(pageId: string): Promise<void> {
  const caller = await callerForTenant();
  await caller.pages.delete({ pageId });
  revalidatePath('/dashboard/pages');
}
