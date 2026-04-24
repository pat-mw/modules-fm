/**
 * In-memory stub for local dev (gated by `DEV_STUB_VERCEL=true`).
 *
 * Per architecture.md §10:
 *   - addDomain → logs + returns fake DNS instructions
 *   - verifyDomain → always returns `{ verified: true }`
 *   - removeDomain → no-op
 *
 * State lives on the process, not the DB. Hot-reloads wipe it — that
 * matches the "full flow locally in one session" UX (add, verify, done).
 * Per-process state is consistent with how production Vercel also
 * persists across calls within a single deployment.
 */

import { serverEnv } from '@modules-fm/env/server';

import type {
  AddDomainOptions,
  DNSRecord,
  DNSRecordType,
  DomainInfo,
  DomainsClient,
} from './types';

const memory = new Map<string, DomainInfo>();

/**
 * A domain is apex-ish when it has exactly two labels (e.g. `artist1.com`).
 * Good enough for a dev stub; real public-suffix handling lives in the
 * real client's server response.
 */
function looksApex(domain: string): boolean {
  return domain.split('.').filter(Boolean).length === 2;
}

/** Apex-of — `www.artist1.com` → `artist1.com`, `artist1.com` → `artist1.com`. */
function apexOf(domain: string): string {
  const labels = domain.split('.');
  if (labels.length <= 2) return domain;
  return labels.slice(-2).join('.');
}

/**
 * Generates the A or CNAME record the artist needs to set. Always a
 * single-record list (the real client may append TXT challenges via
 * `verification[]`). Named `fakeDnsRecords` rather than the old
 * `fakeVerification` because these are A/CNAME pointing records, not
 * TXT ownership challenges.
 */
function fakeDnsRecords(domain: string): DNSRecord[] {
  if (looksApex(domain)) {
    return [
      {
        type: 'A' satisfies DNSRecordType,
        name: '@',
        value: serverEnv.VERCEL_APEX_IP,
      },
    ];
  }
  // subdomain like `www.artist1.com` → CNAME on the leading label
  const labels = domain.split('.');
  const [leading = 'www'] = labels;
  return [
    {
      type: 'CNAME' satisfies DNSRecordType,
      name: leading,
      value: 'cname.vercel-dns.com',
    },
  ];
}

export class StubDomainsClient implements DomainsClient {
  async addDomain(
    domain: string,
    options?: AddDomainOptions,
  ): Promise<DomainInfo> {
    const info: DomainInfo = {
      name: domain,
      apexName: apexOf(domain),
      verified: false,
      verification: [],
      dnsRecords: fakeDnsRecords(domain),
      raw: {
        source: 'dev-stub',
        createdAt: new Date().toISOString(),
        ...(options?.redirect ? { redirect: options.redirect } : {}),
        ...(options?.redirectStatusCode
          ? { redirectStatusCode: options.redirectStatusCode }
          : {}),
      },
    };
    memory.set(domain, info);
    // eslint-disable-next-line no-console -- dev-only UX affordance
    console.log(
      `[dev-stub/domains] addDomain(${domain}${options?.redirect ? ` → redirect ${options.redirect}` : ''}) → pending, DNS records:`,
      info.dnsRecords,
    );
    return info;
  }

  async verifyDomain(domain: string): Promise<DomainInfo> {
    const existing = memory.get(domain);
    const info: DomainInfo = {
      name: domain,
      apexName: existing?.apexName ?? apexOf(domain),
      verified: true,
      verification: existing?.verification ?? [],
      dnsRecords: existing?.dnsRecords ?? fakeDnsRecords(domain),
      raw: {
        source: 'dev-stub',
        verifiedAt: new Date().toISOString(),
      },
    };
    memory.set(domain, info);
    // eslint-disable-next-line no-console -- dev-only UX affordance
    console.log(`[dev-stub/domains] verifyDomain(${domain}) → verified`);
    return info;
  }

  async removeDomain(domain: string): Promise<void> {
    memory.delete(domain);
    // eslint-disable-next-line no-console -- dev-only UX affordance
    console.log(`[dev-stub/domains] removeDomain(${domain}) → removed`);
  }

  async getDomainInfo(domain: string): Promise<DomainInfo | null> {
    const cached = memory.get(domain);
    if (cached) return cached;
    // Dev-stub courtesy: if we have no memory for this domain, it was
    // likely created in a previous process (server restart, SQL seed,
    // etc.). Synthesize a pending-state DomainInfo so the UI still
    // renders the records an artist would have to set. In prod, Vercel
    // is the source of truth and will return fresh data.
    return {
      name: domain,
      apexName: apexOf(domain),
      verified: false,
      verification: [],
      dnsRecords: fakeDnsRecords(domain),
      raw: { source: 'dev-stub', synthesized: true },
    };
  }
}
