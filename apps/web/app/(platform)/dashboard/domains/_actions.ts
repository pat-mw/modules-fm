'use server';

import { headers as nextHeaders } from 'next/headers';

import { requireUser } from '@modules-fm/auth/server';
import type { BlockStatusResponse } from '@modules-fm/domains';
import { createServerCaller } from '@modules-fm/orpc/client/server';

/**
 * Server actions consumed by the Vercel Platforms blocks on
 * `/dashboard/domains`. Each resolves the logged-in user's primary
 * tenant (first-and-only tenant in the current bootstrap state), then
 * invokes the matching `domains.*` oRPC procedure with an
 * `x-tenant-id`-augmented Headers object.
 *
 * Single-tenant for now — matches the current dashboard scope. Once
 * multi-tenant tenant-switcher UI lands, `resolveActiveTenantId` grows
 * into a cookie/URL-param read (same contract, different source).
 */

async function buildTenantHeaders(): Promise<Headers> {
  // The block calls these actions without tenant context in scope. Re-resolve
  // the user's primary tenant per invocation; the overhead is a single
  // `tenant_members` lookup and avoids stashing tenant state in a cookie
  // before the tenant-switcher UI exists.
  await requireUser('/login');
  const incoming = await nextHeaders();
  const caller = await createServerCaller(incoming);
  const rows = await caller.tenants.listMine();
  const first = rows[0];
  if (!first) {
    throw new Error(
      'No tenant found for signed-in user. Seed a tenant or add a `tenant_members` row.',
    );
  }
  // Clone and set x-tenant-id so tenantProcedure's middleware picks it up.
  const outgoing = new Headers(incoming);
  outgoing.set('x-tenant-id', first.tenant.id);
  return outgoing;
}

async function callerForTenant() {
  const h = await buildTenantHeaders();
  return createServerCaller(h);
}

/** Add a custom domain. Called by the `<CustomDomain />` block on Save. */
export async function addDomain(domain: string): Promise<void> {
  const caller = await callerForTenant();
  await caller.domains.add({ domain });
}

/**
 * Poll-friendly status read. The block's `useSWR` hook calls this
 * every 20 seconds; the oRPC procedure composes `toBlockStatus(row, info)`
 * and handles the "not yet added" case.
 */
export async function getDomainStatus(
  domain: string,
): Promise<BlockStatusResponse> {
  const caller = await callerForTenant();
  return caller.domains.getStatus({ domain });
}

/**
 * Run Vercel's verify flow and flip the DB row to `active` if verified.
 * Not part of the Vercel Platforms block contract — exposed here because
 * the stub-client dev flow needs a way to trigger verification
 * deterministically. In prod the reconciler cron handles this.
 */
export async function verifyDomainById(domainId: string): Promise<void> {
  const caller = await callerForTenant();
  await caller.domains.verify({ domainId });
}

/** Soft-remove a custom domain. */
export async function removeDomainById(domainId: string): Promise<void> {
  const caller = await callerForTenant();
  await caller.domains.remove({ domainId });
}
