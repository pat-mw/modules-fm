'use server';

import type { BlockStatusResponse } from '@modules-fm/domains';
import { callerForTenant } from '@modules-fm/orpc/caller-helpers';

/**
 * Server actions consumed by the Vercel Platforms blocks on
 * `/dashboard/domains`. Each resolves the logged-in user's primary
 * tenant via the shared `callerForTenant` helper (single-tenant
 * convention from bootstrap update_17) and invokes the matching
 * `domains.*` oRPC procedure. When a tenant-switcher lands, the
 * helper swaps its tenant source (cookie / URL param / explicit pick)
 * and every action here picks it up.
 */

/**
 * Outcome of an `addDomain` action. Returned as a discriminated union
 * instead of throwing so Next.js 15 server-action error redaction (which
 * in production strips `err.message` and surfaces only a digest) doesn't
 * hide the real reason from the form. Client code checks `result.ok`
 * and renders `result.error` directly.
 */
export type AddDomainActionResult =
  | {
      ok: true;
      /**
       * `null` when no sibling add was attempted (subdomain input or
       * `www.<apex>` already present). Otherwise success or the captured
       * sibling-side error string.
       */
      sibling: null | { ok: true } | { ok: false; error: string };
    }
  | { ok: false; error: string };

/**
 * Add a custom domain. Called by the `<CustomDomain />` block on Save.
 * When the input is an apex, the server also attempts to register
 * `www.<apex>` with a redirect; the sibling outcome is surfaced so the
 * form can show a non-fatal warning if that leg fails.
 */
export async function addDomain(
  domain: string,
): Promise<AddDomainActionResult> {
  try {
    const caller = await callerForTenant();
    const { sibling } = await caller.domains.add({ domain });
    return {
      ok: true,
      sibling: sibling.attempted
        ? sibling.ok
          ? { ok: true }
          : { ok: false, error: sibling.error }
        : null,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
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
