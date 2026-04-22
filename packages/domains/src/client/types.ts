/**
 * Narrow contract the rest of `@modules-fm/domains` programs against.
 *
 * Field names match the Vercel Platforms block `DNSRecord` interface
 * (see `src/view.ts`) so `toDNSRecords(info)` is a pass-through rather
 * than a rename. The `RealDomainsClient` adapts `@vercel/sdk`'s
 * `{ type, domain, value, reason }` response to this shape at the
 * boundary.
 */

/** Standard DNS record types the block accepts. */
export type DNSRecordType =
  | 'A'
  | 'AAAA'
  | 'CNAME'
  | 'MX'
  | 'NS'
  | 'SOA'
  | 'PTR'
  | 'SRV'
  | 'TXT'
  | 'CAA';

/**
 * A single DNS record the artist must configure. Shape is deliberately
 * aligned with the `<DNSTable />` block (`@vercel/platforms`) so the
 * view-layer mapper is a direct pass-through.
 */
export type DNSRecord = {
  type: DNSRecordType;
  name: string;
  value: string;
  ttl?: string;
  /** Vercel-provided explanation when the record is misconfigured. */
  reason?: string;
};

/** The wrapper's normalised view of a custom domain. */
export type DomainInfo = {
  name: string;
  verified: boolean;
  verification: DNSRecord[];
  /**
   * Raw provider response (Vercel SDK body or stub-constructed payload).
   * Stashed on `custom_domains.vercel_config` for debugging and future
   * column-extraction if a stable field ever needs to graduate.
   */
  raw: unknown;
};

export interface DomainsClient {
  addDomain(domain: string): Promise<DomainInfo>;
  verifyDomain(domain: string): Promise<DomainInfo>;
  removeDomain(domain: string): Promise<void>;
  getDomainInfo(domain: string): Promise<DomainInfo | null>;
}

/** Thrown when the real client is requested but required env is missing. */
export class DomainsConfigError extends Error {
  constructor(missing: readonly string[]) {
    super(
      `@modules-fm/domains: missing required env var(s): ${missing.join(
        ', ',
      )}. Set them or flip DEV_STUB_VERCEL=true.`,
    );
    this.name = 'DomainsConfigError';
  }
}

/** Thrown when a domain is already registered (unique-conflict on add). */
export class DomainsAlreadyRegisteredError extends Error {
  constructor(public readonly domain: string) {
    super(`Domain already registered: ${domain}`);
    this.name = 'DomainsAlreadyRegisteredError';
  }
}

/** Thrown when an op targets a row that does not exist or is not owned. */
export class DomainsNotFoundError extends Error {
  constructor(public readonly domainId: string) {
    super(`Domain not found: ${domainId}`);
    this.name = 'DomainsNotFoundError';
  }
}
