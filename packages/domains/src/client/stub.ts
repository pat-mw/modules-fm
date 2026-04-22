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

import type {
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

function fakeVerification(domain: string): DNSRecord[] {
  if (looksApex(domain)) {
    return [
      {
        type: 'A' satisfies DNSRecordType,
        name: '@',
        value: '76.76.21.21',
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
  async addDomain(domain: string): Promise<DomainInfo> {
    const info: DomainInfo = {
      name: domain,
      verified: false,
      verification: fakeVerification(domain),
      raw: { source: 'dev-stub', createdAt: new Date().toISOString() },
    };
    memory.set(domain, info);
    // eslint-disable-next-line no-console -- dev-only UX affordance
    console.log(
      `[dev-stub/domains] addDomain(${domain}) → pending, DNS records:`,
      info.verification,
    );
    return info;
  }

  async verifyDomain(domain: string): Promise<DomainInfo> {
    const existing = memory.get(domain);
    const info: DomainInfo = {
      name: domain,
      verified: true,
      verification: existing?.verification ?? fakeVerification(domain),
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
    return memory.get(domain) ?? null;
  }
}
