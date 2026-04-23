/**
 * `editor` router — procedures that serve the page-builder's Editor
 * components.
 *
 * Separate from `pages` / `tenantModules` / etc. because these are
 * *admin-side, editor-local* queries driven by artist UI inside an
 * individual block's Editor — not tenant-facing CRUD surfaces. Keeping
 * them in their own namespace avoids mixing "the artist's canonical
 * page-list" (served by `pages.list`) with "a dropdown helper" (served
 * here).
 *
 * ### Why `authedProcedure`, not `tenantProcedure`
 *
 * Editor components run inside the browser bundle, not a server action,
 * so the caller can't easily set `x-tenant-id` the way the dashboard's
 * server actions can (they read `tenant_members` during server-action
 * execution to set the header on the forwarded call). Rather than
 * plumbing a tenant id through the builder's React context down to
 * every Editor, this router resolves the caller's tenant from
 * `tenant_members` on every call — matching the
 * "single-tenant server-action convention" from bootstrap/update_17.
 *
 * When a tenant-switcher lands, this helper lifts into
 * `@modules-fm/tenant/resolve-caller` (or similar) and both this
 * router and the server-action callerForTenant() helper use it.
 * Until then, both forms read the same `tenants.listMine()` →
 * "take the first row" convention.
 */

import { and, eq } from 'drizzle-orm';

import { pages, tenantMembers } from '@modules-fm/db/schema/core';

import { unauthorized } from '../errors';
import { authedProcedure } from '../procedures';

async function resolveCallerTenantId(
  context: { user: { id: string }; db: typeof import('@modules-fm/db').db },
): Promise<string> {
  const [row] = await context.db
    .select({ tenantId: tenantMembers.tenantId })
    .from(tenantMembers)
    .where(eq(tenantMembers.userId, context.user.id))
    .limit(1);
  if (!row) {
    throw unauthorized(
      'Signed-in user has no tenant membership. Editor procedures require at least one tenant.',
    );
  }
  return row.tenantId;
}

export const editorRouter = {
  pages: {
    /**
     * Lightweight list of the caller's pages — id, slug, title, status
     * only. Shaped for dropdown pickers inside block Editors (e.g. the
     * `link-tree` Editor's internal-page URL autocompleter). The
     * canonical `pages.list` returns full rows for the dashboard list
     * UI.
     */
    list: authedProcedure.handler(async ({ context }) => {
      const tenantId = await resolveCallerTenantId(context);
      const rows = await context.db
        .select({
          id: pages.id,
          slug: pages.slug,
          title: pages.title,
          status: pages.status,
        })
        .from(pages)
        .where(eq(pages.tenantId, tenantId));
      return rows;
    }),
  },
};
