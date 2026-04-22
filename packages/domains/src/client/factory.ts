/**
 * Factory — pick the real or stub client based on `DEV_STUB_VERCEL`.
 *
 * Lazily constructs on call, not at module init, so importing the
 * barrel from a context where env hasn't loaded yet (e.g. a build-time
 * script) doesn't trip the real client's env-presence assertion.
 */

import { serverEnv } from '@modules-fm/env/server';

import { RealDomainsClient } from './real';
import { StubDomainsClient } from './stub';
import type { DomainsClient } from './types';

let cached: DomainsClient | null = null;

export function createDomainsClient(): DomainsClient {
  if (cached) return cached;

  if (serverEnv.DEV_STUB_VERCEL) {
    cached = new StubDomainsClient();
    return cached;
  }

  cached = new RealDomainsClient({
    token: serverEnv.VERCEL_TOKEN ?? '',
    teamId: serverEnv.VERCEL_TEAM_ID ?? '',
    projectId: serverEnv.VERCEL_PROJECT_ID ?? '',
  });
  return cached;
}

/** Test-only — reset the cached client between smoke probes. */
export function __resetDomainsClientForTests(): void {
  cached = null;
}
