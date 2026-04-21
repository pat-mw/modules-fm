/**
 * `tenantModules` router — enable / disable / configure modules per tenant.
 *
 * `list` is real. Mutations are stubbed and will surface the `handle_new_user`
 * / `revalidateTag` touch-points in subsequent updates (see open questions
 * carried from update_09).
 */

import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { tenantModules, modules } from '@modules-fm/db/schema/core';

import { tenantProcedure } from '../procedures.js';
import { notImplemented } from '../errors.js';

export const tenantModulesRouter = {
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

  /** Enable a module for this tenant. */
  enable: tenantProcedure
    .input(z.object({ moduleSlug: z.string() }))
    .handler(async () => {
      throw notImplemented(
        'tenantModules.enable — also needs revalidateTag for host + tenant cache',
      );
    }),

  /** Soft-disable a module (row deleted; module-owned data retained). */
  disable: tenantProcedure
    .input(z.object({ moduleSlug: z.string() }))
    .handler(async () => {
      throw notImplemented('tenantModules.disable');
    }),

  /** Update a module's per-tenant settings (validated against the module's Zod schema). */
  updateSettings: tenantProcedure
    .input(
      z.object({
        moduleSlug: z.string(),
        settings: z.record(z.unknown()),
      }),
    )
    .handler(async () => {
      throw notImplemented(
        'tenantModules.updateSettings — requires module registry + Zod-backed validator',
      );
    }),
};
