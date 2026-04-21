/**
 * oRPC request context.
 *
 * `buildContext` is called once per incoming request (in the fetch handler)
 * and produces a `BaseContext` — everything that's known *before* any
 * procedure-level middleware runs. Middleware may extend the context:
 *
 *   - `authedProcedure` asserts `user` is non-null
 *   - `tenantProcedure` adds a resolved `tenant` + member `role` (and the
 *      `getTenantModule` loader)
 *   - `publicTenantProcedure` also adds `tenant` + `getTenantModule`, but
 *      resolves from the `Host` header rather than an `x-tenant-id` header
 *
 * The "how does the server know which tenant?" question has two answers:
 *
 *   1. Authenticated artist operating on their tenant (dashboard / server
 *      action) — the caller sets an `x-tenant-id` header; `tenantProcedure`
 *      reads it, verifies membership, and loads the tenant row.
 *   2. Public site visitor — `publicTenantProcedure` resolves the tenant
 *      from the `Host` header via `@modules-fm/tenant.resolveTenant`.
 *
 * Keeping these separate keeps each procedure's "how is the tenant known?"
 * predictable and doesn't conflate site visitors with authenticated users.
 */

import { db } from '@modules-fm/db';
import type { Tenant, TenantMember, Profile } from '@modules-fm/db/types';
import type { ResolvedTenant } from '@modules-fm/tenant';

/**
 * Authenticated user on the context. Matches the shape of the Supabase
 * `auth.users` record that `getUser()` returns — kept intentionally narrow
 * so callers don't rely on fields Supabase may change. If a caller needs
 * the full `User` object, they can pass `context.headers` to their own
 * `createServerSupabaseClient()` and re-fetch.
 */
export type AuthUser = {
  id: string;
  email: string | null;
};

/**
 * Per-tenant module loader used by `moduleProcedure` and, optionally, by
 * public visitor procedures that want to read a module's tenant-scoped
 * settings without re-querying per call.
 */
export type TenantModuleLoader = (
  slug: string,
) => Promise<{ settings: unknown; pinnedVersion: number | null } | null>;

/**
 * The context every procedure starts with. Middleware narrows / extends
 * this; see `procedures.ts`.
 */
export type BaseContext = {
  /** Null when the request is unauthenticated. */
  user: AuthUser | null;
  /** Drizzle client bound to the platform database. */
  db: typeof db;
  /** Original `Request.headers`. Middleware reads `x-tenant-id`, `host`, etc. */
  headers: Headers;
};

/** Extra fields that tenant-scoped procedures put on the context. */
export type TenantContextExtras = {
  tenant: Tenant | ResolvedTenant;
  /**
   * The caller's membership row — present for authed tenant procedures,
   * absent for public visitor procedures (where there is no caller user).
   */
  member?: TenantMember;
  getTenantModule: TenantModuleLoader;
};

/** Extra fields the platform-admin procedure puts on the context. */
export type PlatformAdminContextExtras = {
  adminProfile: Profile;
};

/** Extra fields the moduleProcedure puts on the context. */
export type ModuleContextExtras = {
  moduleSlug: string;
  moduleSettings: unknown;
  modulePinnedVersion: number | null;
};

/**
 * Build the base context for a single incoming request.
 *
 * Intentionally light: we *don't* fetch the user here (that's a network
 * hop to Supabase). The `authedProcedure` middleware does the fetch
 * lazily so public procedures don't pay for it.
 */
export async function buildContext({
  headers,
}: {
  headers: Headers;
}): Promise<BaseContext> {
  return {
    user: null,
    db,
    headers,
  };
}

export type { ResolvedTenant };
