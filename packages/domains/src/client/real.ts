/**
 * Real client — thin adapter over `@vercel/sdk`.
 *
 * Never constructed in dev when `DEV_STUB_VERCEL=true` (factory picks
 * the stub). Missing credentials at construction time throw
 * `DomainsConfigError` so a misconfigured prod-ish env surfaces
 * loudly rather than silently falling back.
 *
 * SDK surface used (verified against @vercel/sdk@1.19):
 *   - client.projects.addProjectDomain({ idOrName, teamId, requestBody: { name, redirect?, redirectStatusCode? } })
 *   - client.projects.verifyProjectDomain({ idOrName, domain, teamId })
 *   - client.projects.removeProjectDomain({ idOrName, domain, teamId })
 *   - client.projects.getProjectDomain({ idOrName, domain, teamId })
 *   - client.domains.getDomainConfig({ domain, teamId })
 *
 * `verifyProjectDomain` doesn't echo the verification array on its
 * response body — if the call returns `verified: false` we re-fetch
 * via `getProjectDomain` to keep `DomainInfo.verification` consistent.
 *
 * `getDomainConfig` is called alongside `getProjectDomain` on every
 * read/add so `DomainInfo.dnsRecords` carries the A/CNAME record the
 * artist needs to set. Vercel's own response supplies
 * `recommendedIPv4` / `recommendedCNAME` — `serverEnv.VERCEL_APEX_IP`
 * is only a defensive fallback when the response omits it.
 */

import { Vercel } from '@vercel/sdk';

import { serverEnv } from '@modules-fm/env/server';

import {
  DomainsConfigError,
  type AddDomainOptions,
  type DNSRecord,
  type DNSRecordType,
  type DomainInfo,
  type DomainsClient,
} from './types';

export type RealClientConfig = {
  token: string;
  teamId: string;
  projectId: string;
};

type DomainConfig = {
  misconfigured: boolean;
  recommendedIPv4: Array<{ rank: number; value: string[] }>;
  recommendedCNAME: Array<{ rank: number; value: string }>;
};

/** Vercel's verification entries → our `DNSRecord` shape. */
function normaliseVerification(
  raw:
    | ReadonlyArray<{
        type: string;
        domain: string;
        value: string;
        reason?: string;
      }>
    | undefined,
): DNSRecord[] {
  if (!raw) return [];
  return raw.map((v) => ({
    type: v.type.toUpperCase() as DNSRecordType,
    name: v.domain,
    value: v.value,
    reason: v.reason,
  }));
}

/**
 * Turn a domain's `getDomainConfig` response into the single A or CNAME
 * record the artist needs. Returns `null` when `misconfigured === false`
 * (Vercel sees the domain as correctly pointed — no action needed).
 */
function synthesizeDnsRecord(
  name: string,
  apexName: string,
  config: DomainConfig,
): DNSRecord | null {
  if (!config.misconfigured) return null;
  const isApex = name === apexName;
  if (isApex) {
    const ip =
      config.recommendedIPv4.find((r) => r.rank === 1)?.value[0] ??
      config.recommendedIPv4[0]?.value[0] ??
      serverEnv.VERCEL_APEX_IP;
    return { type: 'A', name: '@', value: ip };
  }
  const leading = name.slice(0, name.length - apexName.length - 1);
  const cname =
    config.recommendedCNAME.find((r) => r.rank === 1)?.value ??
    config.recommendedCNAME[0]?.value ??
    'cname.vercel-dns.com';
  return { type: 'CNAME', name: leading, value: cname };
}

export class RealDomainsClient implements DomainsClient {
  private readonly client: Vercel;
  private readonly idOrName: string;
  private readonly teamId: string;

  constructor(config: RealClientConfig) {
    const missing: string[] = [];
    if (!config.token) missing.push('VERCEL_TOKEN');
    if (!config.teamId) missing.push('VERCEL_TEAM_ID');
    if (!config.projectId) missing.push('VERCEL_PROJECT_ID');
    if (missing.length > 0) throw new DomainsConfigError(missing);

    this.client = new Vercel({ bearerToken: config.token });
    this.idOrName = config.projectId;
    this.teamId = config.teamId;
  }

  async addDomain(
    domain: string,
    options?: AddDomainOptions,
  ): Promise<DomainInfo> {
    const res = await this.client.projects.addProjectDomain({
      idOrName: this.idOrName,
      teamId: this.teamId,
      requestBody: {
        name: domain,
        ...(options?.redirect ? { redirect: options.redirect } : {}),
        ...(options?.redirectStatusCode
          ? { redirectStatusCode: options.redirectStatusCode }
          : options?.redirect
            ? { redirectStatusCode: 308 }
            : {}),
      },
    });
    const dnsRecords = await this.fetchDnsRecords(domain, res.apexName);
    return {
      name: res.name,
      apexName: res.apexName,
      verified: res.verified,
      verification: normaliseVerification(res.verification),
      dnsRecords,
      raw: res,
    };
  }

  async verifyDomain(domain: string): Promise<DomainInfo> {
    const res = await this.client.projects.verifyProjectDomain({
      idOrName: this.idOrName,
      teamId: this.teamId,
      domain,
    });
    if (res.verified) {
      // Verified responses don't include a verification array; fine.
      // Still fetch dnsRecords — a domain can be `verified: true` but
      // `misconfigured: true` if TXT is set but A/CNAME isn't.
      const current = await this.getDomainInfo(domain);
      if (current) return current;
      return {
        name: res.name,
        apexName: res.name, // fallback — the follow-up fetch should have populated this
        verified: true,
        verification: [],
        dnsRecords: [],
        raw: res,
      };
    }
    // Not verified — re-fetch so the caller learns which records still need fixing.
    const current = await this.getDomainInfo(domain);
    if (current) return current;
    return {
      name: res.name,
      apexName: res.name,
      verified: false,
      verification: [],
      dnsRecords: [],
      raw: res,
    };
  }

  async removeDomain(domain: string): Promise<void> {
    try {
      await this.client.projects.removeProjectDomain({
        idOrName: this.idOrName,
        teamId: this.teamId,
        domain,
      });
    } catch (err) {
      // 404 = Vercel doesn't have this domain on the project anymore
      // (typically because the user removed it directly via the Vercel
      // dashboard). The DB-side soft-delete should still proceed — the
      // two systems converge to "removed" rather than getting stuck.
      if (isNotFound(err)) return;
      throw err;
    }
  }

  async getDomainInfo(domain: string): Promise<DomainInfo | null> {
    try {
      const res = await this.client.projects.getProjectDomain({
        idOrName: this.idOrName,
        teamId: this.teamId,
        domain,
      });
      const dnsRecords = await this.fetchDnsRecords(domain, res.apexName);
      return {
        name: res.name,
        apexName: res.apexName,
        verified: res.verified,
        verification: normaliseVerification(res.verification),
        dnsRecords,
        raw: res,
      };
    } catch (err) {
      // The SDK throws a typed error on 404; we treat that as "not present".
      // Anything else propagates.
      if (isNotFound(err)) return null;
      throw err;
    }
  }

  /**
   * Pull the A/CNAME record Vercel recommends for this domain. Returns
   * `[]` when the domain is correctly configured or when the config call
   * 404s — the block's 20s poll will backfill on the next tick.
   */
  private async fetchDnsRecords(
    domain: string,
    apexName: string,
  ): Promise<DNSRecord[]> {
    try {
      const config = await this.client.domains.getDomainConfig({
        domain,
        teamId: this.teamId,
      });
      const record = synthesizeDnsRecord(domain, apexName, {
        misconfigured: config.misconfigured,
        recommendedIPv4: config.recommendedIPv4,
        recommendedCNAME: config.recommendedCNAME,
      });
      return record ? [record] : [];
    } catch (err) {
      if (isNotFound(err)) return [];
      throw err;
    }
  }
}

function isNotFound(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const rec = err as Record<string, unknown>;
  const status = rec.statusCode ?? rec.status;
  if (status === 404) return true;
  if (typeof rec.message === 'string' && /not.?found/i.test(rec.message)) {
    return true;
  }
  return false;
}
