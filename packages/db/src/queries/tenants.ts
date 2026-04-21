import { and, eq } from 'drizzle-orm';
import { db } from '../client';
import {
  customDomains,
  tenantModules,
  tenants,
} from '../schema/core';
import type { Tenant } from '../types';

/**
 * Look up a tenant by the host header, checking both the subdomain form
 * (e.g. `artist1.modules.fm`) and any verified custom domain.
 *
 * Upstream (`parseHost` in `@modules-fm/tenant/host`) has already
 * normalised the host to its canonical production shape, so here we only
 * need to handle two cases:
 *
 *   1. `<slug>.<ROOT_DOMAIN>`  → look up by `tenants.slug`
 *   2. `custom.domain.tld`     → look up via `custom_domains` join
 */
export async function loadTenantByHost(
  host: string,
  rootDomain: string,
): Promise<Tenant | null> {
  const suffix = `.${rootDomain}`;
  const slug = host.endsWith(suffix) ? host.slice(0, -suffix.length) : null;

  if (slug) {
    const [row] = await db
      .select()
      .from(tenants)
      .where(eq(tenants.slug, slug))
      .limit(1);
    return row ?? null;
  }

  // Custom domain path. Only `active` custom_domains rows are honoured;
  // `pending` / `verifying` / `removed` all mean "do not serve".
  const [row] = await db
    .select({ tenant: tenants })
    .from(customDomains)
    .innerJoin(tenants, eq(tenants.id, customDomains.tenantId))
    .where(
      and(
        eq(customDomains.domain, host),
        eq(customDomains.status, 'active'),
      ),
    )
    .limit(1);

  return row?.tenant ?? null;
}

/**
 * Which modules does this tenant have enabled? Returns the slugs in
 * insertion order. Caller decides whether to fetch settings on top.
 */
export async function loadEnabledModules(tenantId: string) {
  return db
    .select({
      moduleSlug: tenantModules.moduleSlug,
      settings: tenantModules.settings,
      pinnedVersion: tenantModules.pinnedVersion,
    })
    .from(tenantModules)
    .where(eq(tenantModules.tenantId, tenantId));
}

/**
 * Combined "tenant by host + enabled modules" — the single call the tenant
 * resolver makes. Returning a plain object rather than a class keeps it
 * friendly to `unstable_cache` serialisation.
 */
export async function loadTenantContextByHost(
  host: string,
  rootDomain: string,
) {
  const tenant = await loadTenantByHost(host, rootDomain);
  if (!tenant || tenant.status !== 'active') return null;
  const enabled = await loadEnabledModules(tenant.id);
  return {
    ...tenant,
    enabledModules: enabled.map((e) => e.moduleSlug),
    moduleSettings: Object.fromEntries(
      enabled.map((e) => [e.moduleSlug, e.settings]),
    ),
  };
}
