/**
 * View mappers — project a `(custom_domains row, DomainInfo)` pair
 * onto the shapes the Vercel Platforms UI blocks expect.
 *
 * These exist here (not in the dashboard app) for two reasons:
 *   1. The enum-mapping decision is about "what do we call each
 *      state", which is a domain-package concern, not a UI concern.
 *   2. Pinning the output shape here means the eventual
 *      `/dashboard/domains` scratchpad is a mechanical install +
 *      wire; no re-litigation of status semantics.
 *
 * See `scratchpads/bootstrap/update_14.md` for the full
 * status-mapping table.
 */

import type { CustomDomain } from '@modules-fm/db/types';

import type { DNSRecord, DomainInfo } from './client/types';

/**
 * The four states the `<CustomDomain />` block renders. `'Domain is not added'`
 * is returned by the block's server action when the artist has typed a name
 * but no `custom_domains` row exists yet — the block uses it to invite the
 * user to click Save.
 */
export type BlockStatus =
  | 'Valid Configuration'
  | 'Pending Verification'
  | 'Invalid Configuration'
  | 'Domain is not added';

/** Shape returned by `getDomainStatus(domain)` — the block's server action. */
export type BlockStatusResponse = {
  status: BlockStatus;
  dnsRecordsToSet: DNSRecord[];
};

/**
 * Map (DB row, provider info) → `<CustomDomain />`-compatible status.
 *
 * The row's `status` is our canonical truth; `info` supplies the DNS
 * records the artist still has to set. When we don't have fresh info
 * (e.g. a RSC path that doesn't want to hit Vercel on every render),
 * pass `null` and the mapper will fall back to an empty record list —
 * the block's own 20-second poll will backfill it.
 */
export function toBlockStatus(
  row: Pick<CustomDomain, 'status'>,
  info: DomainInfo | null,
): BlockStatusResponse {
  const dnsRecordsToSet = info ? toDNSRecords(info) : [];
  switch (row.status) {
    case 'active':
      return { status: 'Valid Configuration', dnsRecordsToSet: [] };
    case 'pending':
    case 'verifying':
      return { status: 'Pending Verification', dnsRecordsToSet };
    case 'misconfigured':
      return { status: 'Invalid Configuration', dnsRecordsToSet };
    case 'removed':
      // The UI layer filters `removed` out; this is a safe fallback.
      return { status: 'Invalid Configuration', dnsRecordsToSet: [] };
  }
}

/**
 * Merge the A/CNAME pointing records (`dnsRecords`) with any TXT
 * ownership challenges (`verification`). A/CNAME first because that's
 * the one the artist must set to get routing working; TXT challenges
 * (when Vercel issues them) follow.
 */
export function toDNSRecords(info: DomainInfo): DNSRecord[] {
  return [...info.dnsRecords, ...info.verification];
}
