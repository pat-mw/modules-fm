/**
 * `domains` router — custom-domain lifecycle.
 *
 * `list` is real. The Vercel-SDK-driven mutations (add / verify / remove)
 * land in update_14 when `@modules-fm/domains` ships its real + stub
 * clients. The input/output schemas are stable now so apps/web can
 * compile against them.
 */

import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { customDomains, tenants } from '@modules-fm/db/schema/core';

import { tenantProcedure } from '../procedures.js';
import { notImplemented } from '../errors.js';

export const domainsRouter = {
  /** All custom domains for the current tenant, with status. */
  list: tenantProcedure.handler(async ({ context }) => {
    const rows = await context.db
      .select()
      .from(customDomains)
      .where(eq(customDomains.tenantId, context.tenant.id));
    return rows;
  }),

  /** Register a new custom domain. Returns DNS instructions. */
  add: tenantProcedure
    .input(z.object({ domain: z.string().min(3).max(253) }))
    .handler(async () => {
      throw notImplemented(
        'domains.add — needs @modules-fm/domains (update_14)',
      );
    }),

  /** Poll Vercel; flip to `active` if verified. */
  verify: tenantProcedure
    .input(z.object({ domainId: z.string().uuid() }))
    .handler(async () => {
      throw notImplemented('domains.verify');
    }),

  /** Remove a custom domain (revokes Vercel's SSL cert). */
  remove: tenantProcedure
    .input(z.object({ domainId: z.string().uuid() }))
    .handler(async () => {
      throw notImplemented('domains.remove');
    }),

  /** Set one of the tenant's verified domains as the canonical primary. */
  setPrimary: tenantProcedure
    .input(z.object({ domain: z.string() }))
    .handler(async () => {
      throw notImplemented('domains.setPrimary');
    }),
};
