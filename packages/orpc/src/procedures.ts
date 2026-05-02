/**
 * The procedure ladder.
 *
 *   publicProcedure ── authedProcedure ──┬── tenantProcedure ── moduleProcedure(slug)
 *                                        └── platformAdminProcedure
 *                    ── publicTenantProcedure (no auth, resolves tenant from Host)
 *
 * Each rung runs the previous rung's middleware plus one more. Downstream
 * handlers see a richer `context` type because oRPC's Builder merges
 * middleware-added fields into the inferred context.
 *
 * Tenant identity comes from two places depending on the procedure:
 *   - `tenantProcedure` / `moduleProcedure`: `x-tenant-id` request header
 *     (set by the authenticated dashboard caller)
 *   - `publicTenantProcedure`: `host` header, resolved via
 *     `@modules-fm/tenant.resolveTenant`
 *
 * See `context.ts` for the rationale.
 */

import { and, eq } from 'drizzle-orm';
import { os } from '@orpc/server';
import {
  profiles,
  tenantMembers,
  tenantModules,
  tenants,
} from '@modules-fm/db/schema/core';
import { parseHost, resolveTenant } from '@modules-fm/tenant';
import { clientEnv } from '@modules-fm/env/client';
import { createServerSupabaseClient } from '@modules-fm/auth/server';

import type {
  AuthUser,
  BaseContext,
  ModuleContextExtras,
  PlatformAdminContextExtras,
  TenantContextExtras,
  TenantModuleLoader,
} from './context';
import {
  badRequest,
  forbidden,
  notFound,
  unauthorized,
} from './errors';

/**
 * The root builder, typed with our base context.
 */
export const publicProcedure = os.$context<BaseContext>();

/**
 * Loader factory: given a tenant id, returns a function that looks up a
 * row from `tenant_modules` for the given slug. Shared between
 * `tenantProcedure` and `publicTenantProcedure`.
 */
function tenantModuleLoader(
  db: BaseContext['db'],
  tenantId: string,
): TenantModuleLoader {
  return async (slug: string) => {
    const [row] = await db
      .select({
        settings: tenantModules.settings,
        pinnedVersion: tenantModules.pinnedVersion,
      })
      .from(tenantModules)
      .where(
        and(
          eq(tenantModules.tenantId, tenantId),
          eq(tenantModules.moduleSlug, slug),
        ),
      )
      .limit(1);
    return row ?? null;
  };
}

/**
 * `authedProcedure` — asserts the caller has a Supabase session.
 *
 * We fetch the user lazily here (not in `buildContext`) so public
 * endpoints don't pay the Supabase round-trip. `getUser()` verifies the
 * JWT against Supabase — authoritative, suitable for authorization.
 */
export const authedProcedure = publicProcedure.use(async ({ context, next }) => {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw unauthorized();
  }
  const user: AuthUser = { id: data.user.id, email: data.user.email ?? null };
  return next({ context: { ...context, user } });
});

/**
 * `tenantProcedure` — authed + membership check.
 *
 * Requires the caller to set `x-tenant-id`. The middleware:
 *   1. Reads the header; throws `BAD_REQUEST` if absent.
 *   2. Looks up `tenant_members` for `(tenantId, userId)`; throws
 *      `FORBIDDEN` if no row.
 *   3. Loads the tenant row; throws `NOT_FOUND` if missing (the member
 *      row implies the tenant exists, so this is defensive).
 *   4. Attaches `tenant`, `member`, and `getTenantModule` to context.
 */
export const tenantProcedure = authedProcedure.use(
  async ({ context, next }) => {
    const tenantId = context.headers.get('x-tenant-id');
    if (!tenantId) {
      throw badRequest(
        'Missing x-tenant-id header. Tenant-scoped procedures require the caller to specify which tenant.',
      );
    }

    const [member] = await context.db
      .select()
      .from(tenantMembers)
      .where(
        and(
          eq(tenantMembers.tenantId, tenantId),
          eq(tenantMembers.userId, context.user.id),
        ),
      )
      .limit(1);

    if (!member) {
      throw forbidden('Not a member of this tenant');
    }

    const [tenant] = await context.db
      .select()
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);

    if (!tenant) {
      throw notFound('Tenant not found');
    }

    const extras: TenantContextExtras = {
      tenant,
      member,
      getTenantModule: tenantModuleLoader(context.db, tenant.id),
    };
    return next({ context: { ...context, ...extras } });
  },
);

/**
 * `platformAdminProcedure` — authed + `profiles.isPlatformAdmin === true`.
 *
 * Sibling of `tenantProcedure` (not a parent): admins operate on the
 * platform, not on a specific tenant, so they don't need the
 * `x-tenant-id` round-trip.
 */
export const platformAdminProcedure = authedProcedure.use(
  async ({ context, next }) => {
    const [adminProfile] = await context.db
      .select()
      .from(profiles)
      .where(eq(profiles.id, context.user.id))
      .limit(1);

    if (!adminProfile?.isPlatformAdmin) {
      throw forbidden('Platform admin access required');
    }

    const extras: PlatformAdminContextExtras = { adminProfile };
    return next({ context: { ...context, ...extras } });
  },
);

/**
 * `moduleProcedure(slug)` — tenantProcedure + module-enabled check.
 *
 * This is a factory: call it once per module slug to get a procedure
 * builder scoped to that module. The middleware:
 *   1. Reads `tenant_modules` for the current tenant + slug.
 *   2. Throws `FORBIDDEN` if the module isn't enabled.
 *   3. Attaches `moduleSlug`, `moduleSettings`, `modulePinnedVersion`
 *      to context.
 *
 * Note: modules import this factory from `@modules-fm/module-kit`,
 * which re-exports it. That lets `module-kit` own the type surface
 * modules build against without them depending on `@modules-fm/orpc`
 * directly.
 */
export function moduleProcedure(slug: string) {
  return tenantProcedure.use(async ({ context, next }) => {
    const [row] = await context.db
      .select({
        settings: tenantModules.settings,
        pinnedVersion: tenantModules.pinnedVersion,
      })
      .from(tenantModules)
      .where(
        and(
          eq(tenantModules.tenantId, context.tenant.id),
          eq(tenantModules.moduleSlug, slug),
        ),
      )
      .limit(1);

    if (!row) {
      throw forbidden(`Module "${slug}" is not enabled for this tenant`);
    }

    const extras: ModuleContextExtras = {
      moduleSlug: slug,
      moduleSettings: row.settings,
      modulePinnedVersion: row.pinnedVersion,
    };
    return next({ context: { ...context, ...extras } });
  });
}

/**
 * `publicTenantProcedure` — no auth; resolves tenant from `Host` header.
 *
 * Used by site-visitor procedures (public module APIs, e.g.
 * `shows.public.listUpcoming`). Never trust client-supplied tenant ids
 * here — the host header is the only acceptable source of tenancy for
 * unauthenticated traffic (see architecture.md §13).
 */
export const publicTenantProcedure = publicProcedure.use(
  async ({ context, next }) => {
    const rawHost = context.headers.get('host');
    if (!rawHost) {
      throw badRequest('Missing Host header');
    }

    // Normalise via `parseHost` so dev (`*.localhost`) and preview
    // (`*---branch.vercel.app`) shapes both round-trip to the canonical
    // form `resolveTenant` expects. Without this step a client-side
    // caller of any `*.public.*` procedure on `demo.localhost`
    // would 404 even though the SSR path renders correctly — the SSR
    // path normalises in middleware before the rewrite to `/s/[host]`.
    const parsed = parseHost(
      rawHost.split(':')[0]!,
      clientEnv.NEXT_PUBLIC_ROOT_DOMAIN,
    );
    if (parsed.kind !== 'tenant') {
      throw notFound('Not a tenant host');
    }

    const tenant = await resolveTenant(parsed.host);
    if (!tenant) {
      throw notFound('Tenant not found for host');
    }

    const extras: TenantContextExtras = {
      tenant,
      getTenantModule: tenantModuleLoader(context.db, tenant.id),
    };
    return next({ context: { ...context, ...extras } });
  },
);
