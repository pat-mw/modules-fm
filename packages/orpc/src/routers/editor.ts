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
 * server actions can. Rather than plumbing a tenant id through the
 * builder's React context down to every Editor, this router resolves
 * the caller's tenant from `tenant_members` on every call — matching
 * the "single-tenant server-action convention" from bootstrap/update_17
 * via the shared `resolveCallerTenantId` helper in
 * `@modules-fm/orpc/caller-helpers`.
 */

import { eq } from 'drizzle-orm';

import { pages } from '@modules-fm/db/schema/core';

import { resolveCallerTenantId } from '../caller-helpers';
import { authedProcedure } from '../procedures';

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
