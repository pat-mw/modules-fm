/**
 * `tenants` router — CRUD on tenant rows, plus the "which tenants am
 * I a member of" read the dashboard starts from.
 *
 * Most mutations here are stubs that will be backed by real DB work
 * in subsequent updates (the user-facing dashboard flows in update_11+).
 * Input schemas are defined now so the client surface is stable.
 */

import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { tenantMembers, tenants } from '@modules-fm/db/schema/core';
import { isValidTenantSlug } from '@modules-fm/tenant';

import { authedProcedure, tenantProcedure } from '../procedures.js';
import { conflict, notImplemented } from '../errors.js';

const tenantIdInput = z.object({ tenantId: z.string().uuid() });

const createTenantInput = z.object({
  slug: z
    .string()
    .refine(isValidTenantSlug, 'Invalid tenant slug'),
  name: z.string().min(1).max(80),
});

const updateTenantInput = z.object({
  name: z.string().min(1).max(80).optional(),
  primaryDomain: z.string().nullable().optional(),
  theme: z.record(z.unknown()).optional(),
});

export const tenantsRouter = {
  /** Tenants the current user is a member of, with their role. */
  listMine: authedProcedure.handler(async ({ context }) => {
    const rows = await context.db
      .select({
        tenant: tenants,
        role: tenantMembers.role,
      })
      .from(tenantMembers)
      .innerJoin(tenants, eq(tenants.id, tenantMembers.tenantId))
      .where(eq(tenantMembers.userId, context.user.id));
    return rows;
  }),

  /** The tenant the caller is currently scoped to (via `x-tenant-id`). */
  get: tenantProcedure.handler(async ({ context }) => {
    return { tenant: context.tenant, role: context.member?.role ?? null };
  }),

  /**
   * Creates a tenant owned by the caller and inserts the owner row.
   * Slug collision surfaces as `CONFLICT`.
   */
  create: authedProcedure
    .input(createTenantInput)
    .handler(async ({ context, input }) => {
      const [existing] = await context.db
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.slug, input.slug))
        .limit(1);
      if (existing) {
        throw conflict(`Slug "${input.slug}" is already taken`);
      }

      const [row] = await context.db
        .insert(tenants)
        .values({
          slug: input.slug,
          name: input.name,
          ownerId: context.user.id,
        })
        .returning();

      if (!row) {
        throw new Error('Failed to create tenant');
      }

      await context.db.insert(tenantMembers).values({
        tenantId: row.id,
        userId: context.user.id,
        role: 'owner',
      });

      return { tenant: row };
    }),

  /** Update the current tenant's mutable fields. Owners + editors only. */
  update: tenantProcedure
    .input(updateTenantInput)
    .handler(async ({ context, input }) => {
      // TODO: split owner vs editor permissions; for now, any member
      // passing tenantProcedure may update. See update_11+.
      throw notImplemented('tenants.update — implementation lands with the dashboard');
    }),

  /** Suspend a tenant (platform-admin only). Implemented in admin router. */
  suspend: tenantProcedure
    .input(tenantIdInput)
    .handler(async () => {
      throw notImplemented('tenants.suspend — see admin.suspendTenant');
    }),

  /** Restore a tenant previously suspended. */
  restore: tenantProcedure
    .input(tenantIdInput)
    .handler(async () => {
      throw notImplemented('tenants.restore — see admin router');
    }),
};
