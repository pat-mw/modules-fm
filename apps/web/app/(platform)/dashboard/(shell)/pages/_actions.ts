'use server';

import { headers as nextHeaders } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import { requireUser } from '@modules-fm/auth/server';
import { ORPCError } from '@modules-fm/orpc';
import { createServerCaller } from '@modules-fm/orpc/client/server';

/**
 * Server actions for the `/dashboard/pages` list: create + delete.
 *
 * Builder-side actions (per-block mutations, publish/unpublish, etc.)
 * live in `pages/[pageId]/_actions.ts` so the two surfaces don't fight
 * over the single-tenant boilerplate + the revalidate-path targets stay
 * obvious at the call site.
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
