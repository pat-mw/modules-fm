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
import {
  RESERVED_SUBDOMAINS,
  SLUG_REGEX,
  isValidTenantSlug,
} from '@modules-fm/tenant';

import { authedProcedure, tenantProcedure } from '../procedures';
import { conflict, notImplemented } from '../errors';

const tenantIdInput = z.object({ tenantId: z.string().uuid() });

const createTenantInput = z.object({
  slug: z
    .string()
    .refine(isValidTenantSlug, 'Invalid tenant slug'),
  name: z.string().min(1).max(80).optional(),
});

const updateTenantInput = z.object({
  name: z.string().min(1).max(80).optional(),
  primaryDomain: z.string().nullable().optional(),
  theme: z.record(z.unknown()).optional(),
});

/**
 * Result returned by `checkSlugAvailability`. A discriminated union so
 * the UI reads `data.available` first and can safely access `reason`
 * only on the false branch. Keep the shape narrow — no suggestions, no
 * catalog-aware fallbacks. If the slug doesn't work, the user retypes.
 */
const checkSlugInput = z.object({
  slug: z.string().max(64),
});

type SlugAvailability =
  | { available: true }
  | { available: false; reason: 'invalid' | 'reserved' | 'taken' };

/**
 * Postgres unique-violation error code. Emitted when two concurrent
 * `tenants.create` calls race past the availability check and hit the
 * `tenants_slug_idx` unique constraint simultaneously. We catch it to
 * surface a typed `CONFLICT` rather than letting a raw pg error leak.
 */
const PG_UNIQUE_VIOLATION = '23505';

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: unknown }).code === PG_UNIQUE_VIOLATION
  );
}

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

  /**
   * Report whether a subdomain is available to claim. Called from the
   * `/welcome` step-2 input as the user types. Pure checks happen first
   * (no DB roundtrip for obviously-invalid or reserved shapes); only
   * well-formed candidates hit the DB. Returns a discriminated union so
   * the UI can drive its state (idle/invalid/reserved/taken/available)
   * from a single response.
   */
  checkSlugAvailability: authedProcedure
    .input(checkSlugInput)
    .handler(async ({ context, input }): Promise<SlugAvailability> => {
      const slug = input.slug.toLowerCase().trim();

      if (
        slug.length < 2 ||
        slug.length > 32 ||
        !SLUG_REGEX.test(slug)
      ) {
        return { available: false, reason: 'invalid' };
      }

      if (RESERVED_SUBDOMAINS.has(slug)) {
        return { available: false, reason: 'reserved' };
      }

      const [existing] = await context.db
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.slug, slug))
        .limit(1);

      if (existing) {
        return { available: false, reason: 'taken' };
      }

      return { available: true };
    }),

  /** The tenant the caller is currently scoped to (via `x-tenant-id`). */
  get: tenantProcedure.handler(async ({ context }) => {
    return { tenant: context.tenant, role: context.member?.role ?? null };
  }),

  /**
   * Creates a tenant owned by the caller and inserts the owner row.
   *
   * Slug validation runs server-side too — the UI already checked, but
   * a malicious caller could skip it. If the slug was taken between the
   * UI's availability check and this call, the unique constraint on
   * `tenants.slug` (`tenants_slug_idx`) is the backstop; we catch the
   * `23505` and re-throw as `CONFLICT`. `name` defaults to the slug
   * when omitted (step-2 onboarding doesn't collect it).
   */
  create: authedProcedure
    .input(createTenantInput)
    .handler(async ({ context, input }) => {
      const slug = input.slug.toLowerCase().trim();
      if (!isValidTenantSlug(slug)) {
        throw conflict(`Slug "${slug}" is not a valid tenant slug`);
      }

      const name = input.name?.trim() || slug;

      try {
        const row = await context.db.transaction(async (tx) => {
          const [inserted] = await tx
            .insert(tenants)
            .values({
              slug,
              name,
              ownerId: context.user.id,
            })
            .returning();

          if (!inserted) {
            throw new Error('Failed to create tenant');
          }

          await tx.insert(tenantMembers).values({
            tenantId: inserted.id,
            userId: context.user.id,
            role: 'owner',
          });

          return inserted;
        });

        return { tenant: row };
      } catch (err) {
        if (isUniqueViolation(err)) {
          throw conflict(`Slug "${slug}" is already taken`);
        }
        throw err;
      }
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
