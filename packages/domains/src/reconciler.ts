/**
 * Reconciler — cron-callable periodic re-verification.
 *
 * Walks every `pending` / `verifying` row, re-asks the provider, and
 * updates the DB + host-tag cache. Returns a summary so the cron
 * route can log a one-liner per run.
 *
 * Pure async function; no HTTP framework dep. The eventual cron
 * route (`apps/web/app/api/cron/domains/route.ts`) is a thin wrapper
 * around this call.
 */

import { eq, inArray } from 'drizzle-orm';

import type { DB } from '@modules-fm/db';
import { customDomains } from '@modules-fm/db/schema/core';
import { invalidateTenantByHost } from '@modules-fm/tenant';

import { createDomainsClient } from './client/factory';
import type { DomainsClient } from './client/types';

export type ReconcileDomainsArgs = {
  db: DB;
  /** Optional override for tests. */
  client?: DomainsClient;
};

export type ReconcileDomainsResult = {
  total: number;
  flipped: number;
  errors: Array<{ domain: string; error: string }>;
};

const NON_TERMINAL = ['pending', 'verifying'] as const;

export async function reconcileDomains({
  db,
  client = createDomainsClient(),
}: ReconcileDomainsArgs): Promise<ReconcileDomainsResult> {
  const candidates = await db
    .select()
    .from(customDomains)
    .where(inArray(customDomains.status, [...NON_TERMINAL]));

  const result: ReconcileDomainsResult = {
    total: candidates.length,
    flipped: 0,
    errors: [],
  };

  for (const row of candidates) {
    try {
      const info = await client.getDomainInfo(row.domain);
      if (!info) {
        // The provider lost track of us — mark as misconfigured so the
        // UI prompts the artist to re-add, rather than silently stalling.
        await db
          .update(customDomains)
          .set({
            status: 'misconfigured',
            lastCheckedAt: new Date(),
          })
          .where(columnEq(row.id));
        continue;
      }

      if (info.verified) {
        await db
          .update(customDomains)
          .set({
            status: 'active',
            vercelConfig: info.raw as never,
            lastCheckedAt: new Date(),
          })
          .where(columnEq(row.id));
        // Count the flip the moment the DB row changed. Cache
        // invalidation can legitimately fail in standalone contexts
        // (no Next request store) and we don't want to under-report.
        result.flipped += 1;
        // eslint-disable-next-line no-console -- operator-facing breadcrumb
        console.log(`[domains/reconciler] ${row.domain} → active`);
        await invalidateTenantByHost(row.domain);
      } else {
        // Still not verified; refresh the stashed verification records.
        await db
          .update(customDomains)
          .set({
            status: 'verifying',
            vercelConfig: info.raw as never,
            lastCheckedAt: new Date(),
          })
          .where(columnEq(row.id));
      }
    } catch (err) {
      result.errors.push({
        domain: row.domain,
        error: err instanceof Error ? err.message : String(err),
      });
      // eslint-disable-next-line no-console -- operator-facing breadcrumb
      console.error(
        `[domains/reconciler] ${row.domain} failed:`,
        err,
      );
    }
  }

  return result;
}

// Separate out the `eq(customDomains.id, ...)` call so the main loop stays
// legible. Drizzle's type for .where accepts any SQL fragment.
function columnEq(id: string) {
  return eq(customDomains.id, id);
}
