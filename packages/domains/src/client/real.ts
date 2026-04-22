/**
 * Real client — thin adapter over `@vercel/sdk`.
 *
 * Never constructed in dev when `DEV_STUB_VERCEL=true` (factory picks
 * the stub). Missing credentials at construction time throw
 * `DomainsConfigError` so a misconfigured prod-ish env surfaces
 * loudly rather than silently falling back.
 *
 * SDK surface used (verified against @vercel/sdk@1.19):
 *   - client.projects.addProjectDomain({ idOrName, teamId, requestBody: { name } })
 *   - client.projects.verifyProjectDomain({ idOrName, domain, teamId })
 *   - client.projects.removeProjectDomain({ idOrName, domain, teamId })
 *   - client.projects.getProjectDomain({ idOrName, domain, teamId })
 *
 * `verifyProjectDomain` doesn't echo the verification array on its
 * response body — if the call returns `verified: false` we re-fetch
 * via `getProjectDomain` to keep `DomainInfo.verification` consistent.
 */

import { Vercel } from '@vercel/sdk';

import {
  DomainsConfigError,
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

  async addDomain(domain: string): Promise<DomainInfo> {
    const res = await this.client.projects.addProjectDomain({
      idOrName: this.idOrName,
      teamId: this.teamId,
      requestBody: { name: domain },
    });
    return {
      name: res.name,
      verified: res.verified,
      verification: normaliseVerification(res.verification),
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
      return {
        name: res.name,
        verified: true,
        verification: [],
        raw: res,
      };
    }
    // Not verified — re-fetch so the caller learns which records still need fixing.
    const current = await this.getDomainInfo(domain);
    if (current) return current;
    return {
      name: res.name,
      verified: false,
      verification: [],
      raw: res,
    };
  }

  async removeDomain(domain: string): Promise<void> {
    await this.client.projects.removeProjectDomain({
      idOrName: this.idOrName,
      teamId: this.teamId,
      domain,
    });
  }

  async getDomainInfo(domain: string): Promise<DomainInfo | null> {
    try {
      const res = await this.client.projects.getProjectDomain({
        idOrName: this.idOrName,
        teamId: this.teamId,
        domain,
      });
      return {
        name: res.name,
        verified: res.verified,
        verification: normaliseVerification(res.verification),
        raw: res,
      };
    } catch (err) {
      // The SDK throws a typed error on 404; we treat that as "not present".
      // Anything else propagates.
      if (isNotFound(err)) return null;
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
