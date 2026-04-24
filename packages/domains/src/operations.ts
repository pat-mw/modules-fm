/**
 * Domain operations — the Node-runtime helpers the oRPC router calls.
 *
 * Each op takes `{ db, tenantId, ... }` and returns a row (or the
 * row + vercel info). oRPC context shape is NOT imported here; the
 * router composes these functions inside its handlers.
 */

import { and, eq } from 'drizzle-orm';

import type { DB } from '@modules-fm/db';
import { customDomains } from '@modules-fm/db/schema/core';
import type { CustomDomain } from '@modules-fm/db/types';
import { serverEnv } from '@modules-fm/env/server';
import { invalidateTenantByHost } from '@modules-fm/tenant';

import { createDomainsClient } from './client/factory';
import {
  DomainsAlreadyRegisteredError,
  DomainsNotFoundError,
  type DomainInfo,
  type DomainsClient,
} from './client/types';

type OperationDeps = {
  db: DB;
  tenantId: string;
  /** Optional override for tests / probes. */
  client?: DomainsClient;
};

/** RFC1035-ish per-label validator. */
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function normaliseDomain(input: string): string {
  return input.trim().toLowerCase().replace(/\.$/, '');
}

export function isValidDomain(domain: string): boolean {
  if (domain.length < 3 || domain.length > 253) return false;
  const labels = domain.split('.');
  if (labels.length < 2) return false;
  return labels.every((label) => LABEL.test(label));
}

/**
 * Reject subdomains of `NEXT_PUBLIC_ROOT_DOMAIN` — those are our own
 * wildcard territory, not an artist's custom domain.
 */
function isOwnedByPlatform(domain: string): boolean {
  const root = serverEnv.NEXT_PUBLIC_ROOT_DOMAIN.toLowerCase();
  return domain === root || domain.endsWith(`.${root}`);
}

/* ─── add ─────────────────────────────────────────────────────────── */

export type AddDomainArgs = OperationDeps & { domain: string };

export async function addDomain({
  db,
  tenantId,
  domain: rawDomain,
  client = createDomainsClient(),
}: AddDomainArgs): Promise<CustomDomain> {
  const domain = normaliseDomain(rawDomain);
  if (!isValidDomain(domain)) {
    throw new Error(`Invalid domain: ${rawDomain}`);
  }
  if (isOwnedByPlatform(domain)) {
    throw new Error(
      `Refusing to register a subdomain of the platform root: ${domain}`,
    );
  }

  // Preflight: if the DB already knows this domain, fail fast before
  // tickling Vercel (a repeat add on the SDK side is idempotent but
  // would dirty our audit history).
  const existing = await db
    .select()
    .from(customDomains)
    .where(eq(customDomains.domain, domain))
    .limit(1);
  if (existing.length > 0) {
    throw new DomainsAlreadyRegisteredError(domain);
  }

  const info = await client.addDomain(domain);

  let inserted: CustomDomain;
  try {
    const rows = await db
      .insert(customDomains)
      .values({
        tenantId,
        domain,
        isApex: isApex(domain),
        status: 'pending',
        vercelConfig: info.raw as never,
      })
      .returning();
    const row = rows[0];
    if (!row) {
      throw new Error(
        `Insert into custom_domains returned no rows for ${domain}`,
      );
    }
    inserted = row;
  } catch (err) {
    // Roll back the Vercel add so the two systems stay in sync. Best
    // effort — if the rollback fails the original error still surfaces.
    await client.removeDomain(domain).catch(() => {
      // eslint-disable-next-line no-console -- diagnostic
      console.error(
        `[domains] rollback removeDomain(${domain}) failed after DB insert error; manual cleanup may be required`,
      );
    });
    throw err;
  }

  return inserted;
}

function isApex(domain: string): boolean {
  return domain.split('.').filter(Boolean).length === 2;
}

function apexOf(domain: string): string {
  const labels = domain.split('.');
  if (labels.length <= 2) return domain;
  return labels.slice(-2).join('.');
}

/* ─── verify ──────────────────────────────────────────────────────── */

export type VerifyDomainArgs = OperationDeps & { domainId: string };

export async function verifyDomain({
  db,
  tenantId,
  domainId,
  client = createDomainsClient(),
}: VerifyDomainArgs): Promise<{ row: CustomDomain; info: DomainInfo }> {
  const row = await loadOwnedRow(db, tenantId, domainId);

  // Idempotent short-circuit: already terminal on our side.
  if (row.status === 'active' || row.status === 'removed') {
    const info: DomainInfo = {
      name: row.domain,
      apexName: apexOf(row.domain),
      verified: row.status === 'active',
      verification: [],
      dnsRecords: [],
      raw: row.vercelConfig ?? null,
    };
    return { row, info };
  }

  const info = await client.verifyDomain(row.domain);

  const nextStatus = info.verified ? 'active' : 'verifying';
  const updated = await db
    .update(customDomains)
    .set({
      status: nextStatus,
      vercelConfig: info.raw as never,
      lastCheckedAt: new Date(),
    })
    .where(eq(customDomains.id, row.id))
    .returning();
  const updatedRow = updated[0];
  if (!updatedRow) {
    throw new Error(
      `custom_domains update returned no rows for id=${row.id}`,
    );
  }

  if (info.verified) {
    await invalidateTenantByHost(row.domain);
  }

  return { row: updatedRow, info };
}

/* ─── remove ──────────────────────────────────────────────────────── */

export type RemoveDomainArgs = OperationDeps & { domainId: string };

export async function removeDomain({
  db,
  tenantId,
  domainId,
  client = createDomainsClient(),
}: RemoveDomainArgs): Promise<CustomDomain> {
  const row = await loadOwnedRow(db, tenantId, domainId);

  await client.removeDomain(row.domain);

  const updated = await db
    .update(customDomains)
    .set({ status: 'removed', lastCheckedAt: new Date() })
    .where(eq(customDomains.id, row.id))
    .returning();
  const updatedRow = updated[0];
  if (!updatedRow) {
    throw new Error(
      `custom_domains update returned no rows for id=${row.id}`,
    );
  }

  await invalidateTenantByHost(row.domain);
  return updatedRow;
}

/* ─── get info ────────────────────────────────────────────────────── */

export type GetDomainInfoArgs = OperationDeps & { domainId: string };

export async function getDomainInfo({
  db,
  tenantId,
  domainId,
  client = createDomainsClient(),
}: GetDomainInfoArgs): Promise<{
  row: CustomDomain;
  info: DomainInfo | null;
}> {
  const row = await loadOwnedRow(db, tenantId, domainId);
  const info = await client.getDomainInfo(row.domain);
  return { row, info };
}

/* ─── helpers ─────────────────────────────────────────────────────── */

async function loadOwnedRow(
  db: DB,
  tenantId: string,
  domainId: string,
): Promise<CustomDomain> {
  const rows = await db
    .select()
    .from(customDomains)
    .where(
      and(
        eq(customDomains.id, domainId),
        eq(customDomains.tenantId, tenantId),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row) throw new DomainsNotFoundError(domainId);
  return row;
}
