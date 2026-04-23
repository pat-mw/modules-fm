/**
 * Shared helpers for the "single-tenant server-action convention" from
 * bootstrap/update_17.
 *
 * There are two call sites that want the same thing:
 *
 *   1. Next.js server actions / RSCs — they want a ready-to-use oRPC
 *      caller with `x-tenant-id` already stamped on the headers.
 *   2. oRPC procedure handlers (e.g. the `editor` router) — they want
 *      the same tenant id, but they already have `db` and `user` in
 *      context, so they don't need the pre-caller round-trip to
 *      `tenants.listMine()`.
 *
 * Both land the same answer ("which tenant does this signed-in user
 * act on by default?") from the same `tenant_members` query. This
 * module exists so the answer is written once. When a tenant-switcher
 * lands and the answer changes — cookie / URL param / explicit pick —
 * both callers pick up the new source without chasing down a dozen
 * copies.
 *
 * The pre-tenant-switcher rule is: take the first `tenant_members`
 * row for the user. No ordering — results are DB-arbitrary. Fine for
 * single-tenant seeded users; the switcher lift replaces this
 * behaviour wholesale.
 */

import { eq } from 'drizzle-orm';
import { headers as nextHeaders } from 'next/headers';

import { requireUser } from '@modules-fm/auth/server';
import { db } from '@modules-fm/db';
import { tenantMembers } from '@modules-fm/db/schema/core';

import { createServerCaller } from './client/server';
import { unauthorized } from './errors';

const NO_TENANT_MESSAGE =
  'No tenant found for signed-in user. Seed a tenant or add a `tenant_members` row.';

/**
 * Low-level tenant lookup used by both helpers below. Returns `null`
 * (rather than throwing) so each caller can pick its own failure mode:
 * oRPC handlers throw `ORPCError('UNAUTHORIZED')`, server actions
 * throw a plain `Error` that Next's error boundary surfaces.
 */
async function findPrimaryTenantId(
  dbClient: typeof db,
  userId: string,
): Promise<string | null> {
  const [row] = await dbClient
    .select({ tenantId: tenantMembers.tenantId })
    .from(tenantMembers)
    .where(eq(tenantMembers.userId, userId))
    .limit(1);
  return row?.tenantId ?? null;
}

/**
 * For oRPC procedure handlers using `authedProcedure` (no `x-tenant-id`
 * header required). Resolves the signed-in user's primary tenant id
 * from the handler context; throws `ORPCError('UNAUTHORIZED')` if the
 * user has no membership.
 *
 * Used by `editor.*` procedures that are authed-but-not-tenant-scoped
 * so Editor components in the browser can call them without plumbing
 * a tenant id through the React tree.
 */
export async function resolveCallerTenantId(context: {
  user: { id: string };
  db: typeof db;
}): Promise<string> {
  const tenantId = await findPrimaryTenantId(context.db, context.user.id);
  if (!tenantId) throw unauthorized(NO_TENANT_MESSAGE);
  return tenantId;
}

/**
 * For Next.js server actions. Runs the shared boilerplate:
 *
 *   1. `requireUser('/login')` — redirect if not signed in.
 *   2. Read the incoming request headers.
 *   3. Query `tenant_members` for the user's primary tenant.
 *   4. Clone the headers, stamp `x-tenant-id`, return them.
 *
 * Callers that want a full caller can use `callerForTenant()` below;
 * exported separately for the one existing caller that needs the
 * headers (e.g. composing a different downstream caller).
 */
export async function buildTenantHeaders(): Promise<Headers> {
  const user = await requireUser('/login');
  const incoming = await nextHeaders();
  const tenantId = await findPrimaryTenantId(db, user.id);
  if (!tenantId) {
    throw new Error(NO_TENANT_MESSAGE);
  }
  const outgoing = new Headers(incoming);
  outgoing.set('x-tenant-id', tenantId);
  return outgoing;
}

/**
 * One-liner over `buildTenantHeaders()` that returns a tenant-scoped
 * oRPC server caller. The standard entry point for
 * `dashboard/**\/_actions.ts`:
 *
 * ```ts
 * export async function enableModule(slug: string) {
 *   const caller = await callerForTenant();
 *   await caller.tenantModules.enable({ moduleSlug: slug });
 * }
 * ```
 */
export async function callerForTenant() {
  const headers = await buildTenantHeaders();
  return createServerCaller(headers);
}
