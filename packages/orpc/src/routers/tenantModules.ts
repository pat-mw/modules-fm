/**
 * `tenantModules` router — enable / disable / configure modules per tenant.
 *
 * `list`, `enable`, `disable` are real. `updateSettings` is stubbed: the
 * core router can't validate module-specific settings without reaching
 * into `@modules-fm/modules`, which the package boundary explicitly
 * forbids (see `router-core.ts`). Real implementation is deferred to
 * the first slice that ships a module with a `settingsSchema` — see
 * `scratchpads/mvp-surfaces/update_03.md` for the tradeoff.
 */

import { z } from 'zod';
import { and, eq } from 'drizzle-orm';

import { serverEnv } from '@modules-fm/env/server';
import {
  customDomains,
  modules,
  tenantModules,
} from '@modules-fm/db/schema/core';
import { invalidateTenantByHost, invalidateTenantById } from '@modules-fm/tenant';

import type { BaseContext, TenantContextExtras } from '../context';
import { badRequest, notFound, notImplemented } from '../errors';
import { tenantProcedure } from '../procedures';

/**
 * Every host tag that can resolve to this tenant:
 *   - The canonical subdomain (`<slug>.<rootDomain>`), always
 *   - Every active custom domain row
 *
 * Used by enable/disable so that `resolveTenant(host)`'s cache is
 * busted on every host the tenant is reachable on. Matches the
 * invalidation pattern in `domains.setPrimary`.
 */
async function listTenantHosts(
  db: BaseContext['db'],
  tenant: TenantContextExtras['tenant'],
): Promise<readonly string[]> {
  const rows = await db
    .select({ domain: customDomains.domain })
    .from(customDomains)
    .where(
      and(
        eq(customDomains.tenantId, tenant.id),
        eq(customDomains.status, 'active'),
      ),
    );
  const subdomain = `${tenant.slug}.${serverEnv.NEXT_PUBLIC_ROOT_DOMAIN}`;
  return [subdomain, ...rows.map((r) => r.domain)];
}

async function bustTenantCaches(
  db: BaseContext['db'],
  tenant: TenantContextExtras['tenant'],
): Promise<void> {
  const hosts = await listTenantHosts(db, tenant);
  await Promise.all(hosts.map((h) => invalidateTenantByHost(h)));
  await invalidateTenantById(tenant.id);
}

export const tenantModulesRouter = {
  /**
   * All module catalog rows (status, version), regardless of whether
   * this tenant has them enabled. Used by `/dashboard/modules` to
   * decide which rows to render and whether the Enable button is
   * reachable — a deprecated or hidden module can't be newly enabled
   * (slice B's `enable` guard), so the UI hides the affordance rather
   * than relying on the error boundary to catch the rejected mutation.
   */
  catalog: tenantProcedure.handler(async ({ context }) => {
    return context.db
      .select({
        slug: modules.slug,
        status: modules.status,
        version: modules.version,
      })
      .from(modules);
  }),

  /** All modules currently enabled for this tenant + their catalog info. */
  list: tenantProcedure.handler(async ({ context }) => {
    const rows = await context.db
      .select({
        moduleSlug: tenantModules.moduleSlug,
        settings: tenantModules.settings,
        pinnedVersion: tenantModules.pinnedVersion,
        enabledAt: tenantModules.enabledAt,
        name: modules.name,
        description: modules.description,
        category: modules.category,
        iconUrl: modules.iconUrl,
        version: modules.version,
        capabilities: modules.capabilities,
      })
      .from(tenantModules)
      .innerJoin(modules, eq(modules.slug, tenantModules.moduleSlug))
      .where(eq(tenantModules.tenantId, context.tenant.id));
    return rows;
  }),

  /**
   * Enable a module for this tenant. Idempotent — re-enabling is a
   * no-op rather than an error (the UI may double-submit). Bumps
   * `revalidateTag` for every host the tenant is reachable on + the
   * tenant tag itself so site renders pick up the change.
   *
   * Rejects modules whose catalog row is `deprecated` / `hidden` —
   * admin has flagged them and new enables should be blocked.
   */
  enable: tenantProcedure
    .input(z.object({ moduleSlug: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      const [catalogRow] = await context.db
        .select({ status: modules.status })
        .from(modules)
        .where(eq(modules.slug, input.moduleSlug))
        .limit(1);

      if (!catalogRow) throw notFound(`Module ${input.moduleSlug} not found`);
      if (catalogRow.status !== 'active') {
        throw badRequest(
          `Module ${input.moduleSlug} is ${catalogRow.status} and can't be enabled`,
        );
      }

      await context.db
        .insert(tenantModules)
        .values({
          tenantId: context.tenant.id,
          moduleSlug: input.moduleSlug,
          settings: {},
        })
        .onConflictDoNothing();

      await bustTenantCaches(context.db, context.tenant);
      return { enabled: true as const };
    }),

  /**
   * Soft-disable: deletes the `tenant_modules` row so routes 404 and
   * blocks are skipped at render time. Module-owned data is retained;
   * re-enabling restores everything. Hard-delete lives on the admin
   * path (architecture §7).
   */
  disable: tenantProcedure
    .input(z.object({ moduleSlug: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      await context.db
        .delete(tenantModules)
        .where(
          and(
            eq(tenantModules.tenantId, context.tenant.id),
            eq(tenantModules.moduleSlug, input.moduleSlug),
          ),
        );

      await bustTenantCaches(context.db, context.tenant);
      return { enabled: false as const };
    }),

  /**
   * Stub. See the file-level comment — validating settings requires
   * reaching into the module's Zod `settingsSchema` (or its JSON-Schema
   * snapshot on the catalog row), and the chosen approach is an
   * architectural call that sits with the first module to actually
   * ship `settingsSchema`.
   */
  updateSettings: tenantProcedure
    .input(
      z.object({
        moduleSlug: z.string(),
        settings: z.record(z.unknown()),
      }),
    )
    .handler(async () => {
      throw notImplemented(
        'tenantModules.updateSettings — deferred until a module ships `settingsSchema`. See scratchpads/mvp-surfaces/update_03.md for the orpc→modules dep-boundary tradeoff.',
      );
    }),
};
