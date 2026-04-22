'use server';

import { headers as nextHeaders } from 'next/headers';
import { revalidatePath } from 'next/cache';

import { requireUser } from '@modules-fm/auth/server';
import { createServerCaller } from '@modules-fm/orpc/client/server';

/**
 * Server actions for `/admin/*`. Admin procedures gate on
 * `profiles.isPlatformAdmin` inside `platformAdminProcedure`, not via
 * `x-tenant-id`, so there's no tenant-header stamping here — just a
 * bare authed caller.
 */

async function adminCaller() {
  await requireUser('/login');
  const incoming = await nextHeaders();
  return createServerCaller(incoming);
}

export async function publishModule(slug: string): Promise<void> {
  const caller = await adminCaller();
  await caller.admin.publishModule({ slug });
  revalidatePath('/admin/modules');
  revalidatePath('/admin');
}

export async function deprecateModule(slug: string): Promise<void> {
  const caller = await adminCaller();
  await caller.admin.deprecateModule({ slug });
  revalidatePath('/admin/modules');
  revalidatePath('/admin');
}

export async function hideModule(slug: string): Promise<void> {
  const caller = await adminCaller();
  await caller.admin.hideModule({ slug });
  revalidatePath('/admin/modules');
  revalidatePath('/admin');
}

export async function setModuleStatus(
  slug: string,
  status: 'active' | 'deprecated' | 'hidden',
): Promise<void> {
  if (status === 'active') return publishModule(slug);
  if (status === 'deprecated') return deprecateModule(slug);
  return hideModule(slug);
}

export async function suspendTenant(tenantId: string): Promise<void> {
  const caller = await adminCaller();
  await caller.admin.suspendTenant({ tenantId });
  revalidatePath('/admin/tenants');
  revalidatePath('/admin');
}

export async function restoreTenant(tenantId: string): Promise<void> {
  const caller = await adminCaller();
  await caller.admin.restoreTenant({ tenantId });
  revalidatePath('/admin/tenants');
  revalidatePath('/admin');
}
