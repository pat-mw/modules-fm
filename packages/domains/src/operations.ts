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

/**
 * Outcome of an `addDomain` call. The primary row (the apex or the
 * subdomain the user typed) is always `row`. When the input was an
 * apex, we also attempt to register `www.<apex>` with a redirect —
 * that outcome is reported via `sibling`. The sibling attempt is
 * best-effort: if it fails, the apex add still succeeds and the caller
 * surfaces a non-fatal warning.
 */
export type AddDomainResult = {
  row: CustomDomain;
  sibling: SiblingOutcome;
};

export type SiblingOutcome =
  | { attempted: false }
  | { attempted: true; ok: true; row: CustomDomain }
  | { attempted: true; ok: false; error: string };

export async function addDomain({
  db,
  tenantId,
  domain: rawDomain,
  client = createDomainsClient(),
}: AddDomainArgs): Promise<AddDomainResult> {
  const domain = normaliseDomain(rawDomain);
  if (!isValidDomain(domain)) {
    throw new Error(`Invalid domain: ${rawDomain}`);
  }
  if (isOwnedByPlatform(domain)) {
    throw new Error(
      `Refusing to register a subdomain of the platform root: ${domain}`,
    );
  }

  // Preflight: if a non-removed row for this domain exists, it's a
  // real conflict (someone already registered it). A soft-removed row
  // is different — the artist previously removed the domain and now
  // wants it back, which we'll resurrect in place below. We only hit
  // Vercel if the DB lookup says the slot is free to fill.
  const existing = await db
    .select()
    .from(customDomains)
    .where(eq(customDomains.domain, domain))
    .limit(1);
  const existingRow = existing[0];
  if (existingRow && existingRow.status !== 'removed') {
    throw new DomainsAlreadyRegisteredError(domain);
  }

  const info = await client.addDomain(domain);

  let inserted: CustomDomain;
  try {
    if (existingRow) {
      // Resurrect: reuse the row id (preserves history), flip back to
      // pending, refresh the provider payload, reset timestamps.
      const rows = await db
        .update(customDomains)
        .set({
          tenantId,
          isApex: isApex(domain),
          status: 'pending',
          vercelConfig: info.raw as never,
          lastCheckedAt: null,
        })
        .where(eq(customDomains.id, existingRow.id))
        .returning();
      const row = rows[0];
      if (!row) {
        throw new Error(
          `Resurrect of custom_domains row returned no rows for ${domain}`,
        );
      }
      inserted = row;
    } else {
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
    }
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

  // Apex input → also register `www.<apex>` with a redirect to the
  // apex, matching Vercel's dashboard behaviour. Best-effort: a
  // sibling failure does NOT roll back the apex.
  const sibling: SiblingOutcome = isApex(domain)
    ? await tryAddSibling({ db, tenantId, client, apex: domain })
    : { attempted: false };

  return { row: inserted, sibling };
}

async function tryAddSibling({
  db,
  tenantId,
  client,
  apex,
}: {
  db: DB;
  tenantId: string;
  client: DomainsClient;
  apex: string;
}): Promise<SiblingOutcome> {
  const www = `www.${apex}`;
  // Look up any existing row (including soft-removed) by the global
  // domain uniqueness slot — the unique index on `custom_domains.domain`
  // is tenant-agnostic.
  const existing = await db
    .select()
    .from(customDomains)
    .where(eq(customDomains.domain, www))
    .limit(1);
  const existingRow = existing[0];
  if (existingRow && existingRow.status !== 'removed') {
    // Active-ish row already exists; silent skip — pairing at render-
    // time will still group them if they share a tenant.
    return { attempted: false };
  }

  try {
    const siblingInfo = await client.addDomain(www, {
      redirect: apex,
      redirectStatusCode: 308,
    });
    let row: CustomDomain | undefined;
    if (existingRow) {
      const rows = await db
        .update(customDomains)
        .set({
          tenantId,
          isApex: false,
          status: 'pending',
          vercelConfig: siblingInfo.raw as never,
          lastCheckedAt: null,
        })
        .where(eq(customDomains.id, existingRow.id))
        .returning();
      row = rows[0];
    } else {
      const rows = await db
        .insert(customDomains)
        .values({
          tenantId,
          domain: www,
          isApex: false,
          status: 'pending',
          vercelConfig: siblingInfo.raw as never,
        })
        .returning();
      row = rows[0];
    }
    if (!row) {
      throw new Error(
        `custom_domains upsert returned no rows for ${www}`,
      );
    }
    return { attempted: true, ok: true, row };
  } catch (err) {
    // Best-effort rollback of the Vercel-side add if we got that far.
    await client.removeDomain(www).catch(() => {});
    const message = err instanceof Error ? err.message : String(err);
    // eslint-disable-next-line no-console -- diagnostic
    console.warn(
      `[domains] sibling addDomain(${www}) failed after apex(${apex}) success: ${message}`,
    );
    return { attempted: true, ok: false, error: message };
  }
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
