/**
 * `domains` router — custom-domain lifecycle.
 *
 * Thin translation layer over `@modules-fm/domains` operations.
 * The package owns DNS validation, Vercel-SDK orchestration, DB
 * writes, and cache invalidation. This file's job is to adapt the
 * typed errors to oRPC error codes and keep input schemas stable.
 */

import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { customDomains, tenants } from '@modules-fm/db/schema/core';
import {
  addDomain,
  DomainsAlreadyRegisteredError,
  DomainsConfigError,
  DomainsNotFoundError,
  isValidDomain,
  normaliseDomain,
  removeDomain,
  verifyDomain,
} from '@modules-fm/domains';
import { serverEnv } from '@modules-fm/env/server';
import {
  invalidateTenantByHost,
  invalidateTenantById,
} from '@modules-fm/tenant';

import { tenantProcedure } from '../procedures';
import { badRequest, conflict, notFound } from '../errors';

const domainInput = z
  .string()
  .min(3)
  .max(253)
  .refine(
    (d) => isValidDomain(normaliseDomain(d)),
    'Invalid domain',
  );

const domainIdInput = z.object({ domainId: z.string().uuid() });

export const domainsRouter = {
  /** All custom domains for the current tenant, with status. */
  list: tenantProcedure.handler(async ({ context }) => {
    const rows = await context.db
      .select()
      .from(customDomains)
      .where(eq(customDomains.tenantId, context.tenant.id));
    return rows;
  }),

  /** Register a new custom domain. Returns the inserted row. */
  add: tenantProcedure
    .input(z.object({ domain: domainInput }))
    .handler(async ({ context, input }) => {
      try {
        const row = await addDomain({
          db: context.db,
          tenantId: context.tenant.id,
          domain: input.domain,
        });
        return row;
      } catch (err) {
        throw translateDomainsError(err);
      }
    }),

  /** Poll Vercel; flip to `active` if verified. */
  verify: tenantProcedure
    .input(domainIdInput)
    .handler(async ({ context, input }) => {
      try {
        return await verifyDomain({
          db: context.db,
          tenantId: context.tenant.id,
          domainId: input.domainId,
        });
      } catch (err) {
        throw translateDomainsError(err);
      }
    }),

  /** Remove a custom domain (revokes Vercel's SSL cert, soft-deletes row). */
  remove: tenantProcedure
    .input(domainIdInput)
    .handler(async ({ context, input }) => {
      try {
        return await removeDomain({
          db: context.db,
          tenantId: context.tenant.id,
          domainId: input.domainId,
        });
      } catch (err) {
        throw translateDomainsError(err);
      }
    }),

  /**
   * Set the canonical primary for this tenant. Accepts:
   *   - `null` → unset (revert to subdomain canonical).
   *   - the tenant's own `{slug}.{root}` subdomain.
   *   - any of the tenant's `active` custom_domains rows.
   */
  setPrimary: tenantProcedure
    .input(z.object({ domain: z.string().nullable() }))
    .handler(async ({ context, input }) => {
      const next = input.domain ? normaliseDomain(input.domain) : null;

      if (next !== null) {
        const allowed = await context.db
          .select({ domain: customDomains.domain })
          .from(customDomains)
          .where(
            and(
              eq(customDomains.tenantId, context.tenant.id),
              eq(customDomains.domain, next),
              eq(customDomains.status, 'active'),
            ),
          )
          .limit(1);
        // Also allow the tenant's own subdomain (not stored in custom_domains).
        const isOwnSubdomain =
          next === `${context.tenant.slug}.${serverEnv.NEXT_PUBLIC_ROOT_DOMAIN}`;
        if (allowed.length === 0 && !isOwnSubdomain) {
          throw badRequest(
            `Primary must be an active custom domain owned by this tenant or the tenant's subdomain. Got: ${next}`,
          );
        }
      }

      const previous = context.tenant.primaryDomain;
      const [updated] = await context.db
        .update(tenants)
        .set({ primaryDomain: next, updatedAt: new Date() })
        .where(eq(tenants.id, context.tenant.id))
        .returning();

      if (!updated) throw new Error('Failed to update tenant primaryDomain');

      // Invalidate both old + new host tags so canonical URLs refresh.
      if (previous) await invalidateTenantByHost(previous);
      if (next) await invalidateTenantByHost(next);
      await invalidateTenantById(context.tenant.id);

      return { tenant: updated };
    }),
};

/* ─── error translation ───────────────────────────────────────────── */

function translateDomainsError(err: unknown): Error {
  if (err instanceof DomainsAlreadyRegisteredError) {
    return conflict(err.message);
  }
  if (err instanceof DomainsNotFoundError) {
    return notFound(err.message);
  }
  if (err instanceof DomainsConfigError) {
    // Operator-facing; surface as plain 500 with the package's message.
    return err;
  }
  if (err instanceof Error) return err;
  return new Error(String(err));
}

