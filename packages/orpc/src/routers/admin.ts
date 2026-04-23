/**
 * `admin` router — platform-admin procedures.
 *
 * Everything here gates on `profiles.isPlatformAdmin`. List reads are
 * real; the five mutations flip catalog status / tenant status and bust
 * host caches on tenant changes.
 *
 * TODO(catalog cache): When we add an `unstable_cache` around the
 * modules catalog reads (none today — `/admin/modules` and
 * `/dashboard/modules` both read live), the three module-status
 * mutations should `revalidateTag` that key. Adding bust logic before
 * there's a cache to bust invites premature invariants, so deferred.
 */

import { z } from 'zod';
import { and, eq } from 'drizzle-orm';

import { serverEnv } from '@modules-fm/env/server';
import {
  customDomains,
  modules,
  moduleStatus,
  tenants,
  tenantStatus,
} from '@modules-fm/db/schema/core';
import { invalidateTenantByHost, invalidateTenantById } from '@modules-fm/tenant';

import type { BaseContext } from '../context';
import { notFound } from '../errors';
import { platformAdminProcedure } from '../procedures';

const moduleStatusValues = moduleStatus.enumValues;
const tenantStatusValues = tenantStatus.enumValues;

/**
 * Every host tag that can resolve to a tenant — the canonical
 * subdomain plus every active custom domain. Mirrors the helper of
 * the same name in `tenantModules.ts`; duplicated for now to keep
 * slice D scoped to admin surfaces. Lift to a shared helper (likely
 * under `@modules-fm/tenant`) if a third caller appears.
 */
async function listTenantHosts(
  db: BaseContext['db'],
  tenant: { id: string; slug: string },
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
  tenant: { id: string; slug: string },
): Promise<void> {
  const hosts = await listTenantHosts(db, tenant);
  await Promise.all(hosts.map((h) => invalidateTenantByHost(h)));
  await invalidateTenantById(tenant.id);
}

async function setModuleStatus(
  db: BaseContext['db'],
  slug: string,
  status: (typeof moduleStatusValues)[number],
) {
  const [row] = await db
    .update(modules)
    .set({ status, updatedAt: new Date() })
    .where(eq(modules.slug, slug))
    .returning();
  if (!row) throw notFound(`modules.${slug}`);
  return row;
}

async function setTenantStatus(
  db: BaseContext['db'],
  tenantId: string,
  status: (typeof tenantStatusValues)[number],
) {
  const [row] = await db
    .update(tenants)
    .set({ status, updatedAt: new Date() })
    .where(eq(tenants.id, tenantId))
    .returning();
  if (!row) throw notFound(`tenants.${tenantId}`);
  await bustTenantCaches(db, { id: row.id, slug: row.slug });
  return row;
}

export const adminRouter = {
  /** Every tenant on the platform, paginated. */
  listTenants: platformAdminProcedure
    .input(
      z
        .object({
          status: z.enum(tenantStatusValues).optional(),
          limit: z.number().int().min(1).max(200).default(50),
        })
        .optional(),
    )
    .handler(async ({ context, input }) => {
      if (input?.status) {
        const rows = await context.db
          .select()
          .from(tenants)
          .limit(input?.limit ?? 50);
        return rows.filter((t) => t.status === input.status);
      }
      return context.db
        .select()
        .from(tenants)
        .limit(input?.limit ?? 50);
    }),

  /** Every module in the catalog, regardless of status. */
  listModules: platformAdminProcedure.handler(async ({ context }) => {
    return context.db.select().from(modules);
  }),

  /** Flip a module's status → `active`. Allows new tenant enablements. */
  publishModule: platformAdminProcedure
    .input(z.object({ slug: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      return setModuleStatus(context.db, input.slug, 'active');
    }),

  /** Flip a module's status → `deprecated`. Existing enablements keep working; new enables are blocked (see tenantModules.enable). */
  deprecateModule: platformAdminProcedure
    .input(z.object({ slug: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      return setModuleStatus(context.db, input.slug, 'deprecated');
    }),

  /** Flip a module's status → `hidden`. Same new-enable block as deprecated; UI signal is "we don't want new users discovering this". */
  hideModule: platformAdminProcedure
    .input(z.object({ slug: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      return setModuleStatus(context.db, input.slug, 'hidden');
    }),

  /** Suspend a tenant — public hosts stop resolving (tenant resolver filters on `status='active'`). Busts every host tag. */
  suspendTenant: platformAdminProcedure
    .input(z.object({ tenantId: z.string().uuid() }))
    .handler(async ({ context, input }) => {
      return setTenantStatus(context.db, input.tenantId, 'suspended');
    }),

  /** Restore a suspended tenant — public hosts resolve again. */
  restoreTenant: platformAdminProcedure
    .input(z.object({ tenantId: z.string().uuid() }))
    .handler(async ({ context, input }) => {
      return setTenantStatus(context.db, input.tenantId, 'active');
    }),

  /** Enum values surfaced for admin UI dropdowns. */
  enums: platformAdminProcedure.handler(async () => {
    return {
      moduleStatus: moduleStatusValues,
      tenantStatus: tenantStatusValues,
    };
  }),
};
