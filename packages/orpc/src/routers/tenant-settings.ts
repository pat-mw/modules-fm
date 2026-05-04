/**
 * `tenantSettings` router — generic per-tenant preferences keyed by
 * `tenantId`. Today the only key is `dashboardChromeTheme`; future
 * keys (notifications, default timezone, billing toggles, …) extend
 * `TenantPreferences` in `@modules-fm/db/schema/core` **without a
 * migration** — the JSONB column is typed wide and the narrow shape
 * is enforced at this boundary via Zod, mirroring how
 * `tenants.updateTheme` validates the theme JSONB.
 *
 * `update` accepts a **partial patch** and merges it with the
 * existing JSONB so flipping one preference doesn't clobber others.
 * Read-then-merge-then-write is fine because per-tenant settings
 * have effectively no concurrent writers (single dashboard
 * operator); if writer collisions ever surface, swap to JSONB
 * concatenation in raw SQL.
 */

import { eq } from 'drizzle-orm';
import { z } from 'zod';

import {
  tenantSettings,
  type TenantPreferences,
} from '@modules-fm/db/schema/core';

import { tenantProcedure } from '../procedures';
import { bustTenantCaches } from './tenants';

/**
 * Narrow Zod validator that mirrors `TenantPreferences`. Add a
 * `.optional()` entry per new preference key — the partial-merge
 * in the `update` handler means partial inputs are fine.
 */
const tenantPreferencesPatchSchema = z.object({
  dashboardChromeTheme: z.boolean().optional(),
  navMode: z.enum(['sidebar', 'dock']).optional(),
});

export const tenantSettingsRouter = {
  /**
   * Read the row, auto-creating a default-valued one on first
   * access. Idempotent — every subsequent caller returns the same
   * row (or the up-to-date one after `update`).
   */
  get: tenantProcedure.handler(async ({ context }) => {
    const [existing] = await context.db
      .select()
      .from(tenantSettings)
      .where(eq(tenantSettings.tenantId, context.tenant.id))
      .limit(1);
    if (existing) return existing;
    const [created] = await context.db
      .insert(tenantSettings)
      .values({ tenantId: context.tenant.id })
      .returning();
    if (!created) {
      // Should never happen — `.returning()` on a successful insert
      // always emits one row. Narrow the type for callers and
      // surface a clear error if Postgres ever surprises us.
      throw new Error(
        'tenantSettings.get: insert returned no rows — DB driver invariant violated',
      );
    }
    return created;
  }),

  /**
   * Merge a partial preferences patch into the existing JSONB and
   * return the updated row. Busts tenant caches for symmetry with
   * the rest of the routers — the flag itself doesn't gate any
   * cached host data today, but a future key might.
   */
  update: tenantProcedure
    .input(z.object({ preferences: tenantPreferencesPatchSchema }))
    .handler(async ({ context, input }) => {
      const [existing] = await context.db
        .select()
        .from(tenantSettings)
        .where(eq(tenantSettings.tenantId, context.tenant.id))
        .limit(1);
      const merged: TenantPreferences = {
        ...(existing?.preferences ?? {}),
        ...input.preferences,
      };
      const [row] = await context.db
        .insert(tenantSettings)
        .values({ tenantId: context.tenant.id, preferences: merged })
        .onConflictDoUpdate({
          target: tenantSettings.tenantId,
          set: { preferences: merged, updatedAt: new Date() },
        })
        .returning();
      if (!row) {
        throw new Error(
          'tenantSettings.update: upsert returned no rows — DB driver invariant violated',
        );
      }
      await bustTenantCaches(context.db, context.tenant);
      return row;
    }),
};
