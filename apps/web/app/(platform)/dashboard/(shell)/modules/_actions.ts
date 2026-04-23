'use server';

import { headers as nextHeaders } from 'next/headers';
import { revalidatePath } from 'next/cache';

import { requireUser } from '@modules-fm/auth/server';
import { createServerCaller } from '@modules-fm/orpc/client/server';

/**
 * Server actions for the `/dashboard/modules` UI. Mirrors the pattern
 * used by `dashboard/domains/_actions.ts`: re-resolve the signed-in
 * user's primary tenant per call (single-tenant convention from
 * bootstrap update_17 — swap one helper when a switcher UI lands),
 * stamp `x-tenant-id` onto the outgoing Headers, hand a tenant-scoped
 * oRPC caller back to the action body.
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
