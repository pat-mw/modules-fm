/**
 * `admin` router — platform-admin procedures.
 *
 * Everything here gates on `profiles.isPlatformAdmin`. The two `list`
 * reads are real; the mutations (`publishModule`, `deprecateModule`,
 * `suspendTenant`) are stubbed — they'll land alongside the admin
 * dashboard in a later update.
 */

import { z } from 'zod';
import { modules, moduleStatus, tenants, tenantStatus } from '@modules-fm/db/schema/core';

import { platformAdminProcedure } from '../procedures.js';
import { notImplemented } from '../errors.js';

const moduleStatusValues = moduleStatus.enumValues;
const tenantStatusValues = tenantStatus.enumValues;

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
      // Minimal implementation: filter on status if provided.
      // Proper pagination (cursor-based) lands with the admin UI.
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

  /** Flip a module's status → `active`. */
  publishModule: platformAdminProcedure
    .input(z.object({ slug: z.string() }))
    .handler(async () => {
      throw notImplemented('admin.publishModule');
    }),

  /** Flip a module's status → `deprecated`. */
  deprecateModule: platformAdminProcedure
    .input(z.object({ slug: z.string() }))
    .handler(async () => {
      throw notImplemented('admin.deprecateModule');
    }),

  /** Suspend a tenant (public hosts stop resolving). */
  suspendTenant: platformAdminProcedure
    .input(z.object({ tenantId: z.string().uuid() }))
    .handler(async () => {
      throw notImplemented('admin.suspendTenant');
    }),

  /** Enum values surfaced for admin UI dropdowns. */
  enums: platformAdminProcedure.handler(async () => {
    return {
      moduleStatus: moduleStatusValues,
      tenantStatus: tenantStatusValues,
    };
  }),
};
