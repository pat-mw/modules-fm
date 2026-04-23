'use server';

import { revalidatePath } from 'next/cache';

import { callerForTenant } from '@modules-fm/orpc/caller-helpers';

/**
 * Server actions for the `/dashboard/modules` UI. Re-resolves the
 * signed-in user's primary tenant on every call via the shared
 * `callerForTenant` helper (single-tenant convention from bootstrap
 * update_17) — when a tenant-switcher lands, that one helper changes
 * and every action in this file picks up the new behaviour.
 */

export async function enableModule(moduleSlug: string): Promise<void> {
  const caller = await callerForTenant();
  await caller.tenantModules.enable({ moduleSlug });
  revalidatePath('/dashboard/modules');
  revalidatePath(`/dashboard/modules/${moduleSlug}`);
}

export async function disableModule(moduleSlug: string): Promise<void> {
  const caller = await callerForTenant();
  await caller.tenantModules.disable({ moduleSlug });
  revalidatePath('/dashboard/modules');
  revalidatePath(`/dashboard/modules/${moduleSlug}`);
}
