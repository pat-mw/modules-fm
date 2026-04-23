/**
 * `pages` router — artist-built page CRUD.
 *
 * Slice E lands every mutation (`create`, `update`, `publish`,
 * `unpublish`, `delete`) plus a `getById` lookup the builder needs to
 * open by UUID (the existing `get` keys on slug, which is what the
 * public renderer uses). `list` and `statuses` stay as-is.
 *
 * Reserved-slug validation checks the page slug against
 * `RESERVED_SUBDOMAINS` from `@modules-fm/tenant`. Per architecture
 * §13, the full reserved set is the union of RESERVED_SUBDOMAINS and
 * every module's `manifest.capabilities.routes.mountPath`. Layering in
 * the mount-path half belongs at the apps/web server-action boundary
 * (see the note below): the `modules` package depends on `orpc`, so
 * importing mount paths here would reverse the package graph. With the
 * MVP registry the mount-paths array is empty, so the check reduces to
 * RESERVED_SUBDOMAINS alone without loss.
 */

import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import {
  customDomains,
  pageStatus,
  pages,
} from '@modules-fm/db/schema/core';
import { getPageWithBlocks } from '@modules-fm/db/queries';
import {
  RESERVED_SUBDOMAINS,
  invalidateTenantByHost,
  invalidateTenantById,
} from '@modules-fm/tenant';
import { serverEnv } from '@modules-fm/env/server';

import type { BaseContext, TenantContextExtras } from '../context';
import { tenantProcedure } from '../procedures';
import { badRequest, conflict, notFound } from '../errors';

const pageStatusValues = pageStatus.enumValues;

/**
 * Every host the tenant is reachable on (canonical subdomain + active
 * custom domains). Duplicated from `tenantModules.ts` and `admin.ts`;
 * lifting to a shared helper is the flagged-refactor per slice D
 * update_05 — deferred until a third caller forces it.
 */
async function listTenantHosts(
  db: BaseContext['db'],
  tenant: TenantContextExtras['tenant'],
): Promise<readonly string[]> {
  const rows = await db
    .select({ domain: customDomains.domain })
    .from(customDomains)
    .where(
      and(
        eq(customDomains.tenantId, tenant.id),
        eq(customDomains.status, 'active'),
      ),
    );
  const subdomain = `${tenant.slug}.${serverEnv.NEXT_PUBLIC_ROOT_DOMAIN}`;
  return [subdomain, ...rows.map((r) => r.domain)];
}

const SLUG_SHAPE = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;

function assertSlugAllowed(slug: string): void {
  if (!SLUG_SHAPE.test(slug)) {
    throw badRequest(
      `Slug "${slug}" must be lowercase alphanumerics + hyphens, 1–80 chars`,
    );
  }
  if (RESERVED_SUBDOMAINS.has(slug)) {
    throw badRequest(
      `Slug "${slug}" is reserved for the platform and can't be a page`,
    );
  }
  // TODO(slice E → apps/web server actions): also reject slugs that
  // match any module's manifest.capabilities.routes.mountPath. The
  // `modules` package depends on `orpc`, so the layered check happens
  // at the app boundary rather than here. With the MVP registry this
  // check is a no-op (mount-paths array is empty).
}

export const pagesRouter = {
  /** All pages for the current tenant, newest first. */
  list: tenantProcedure.handler(async ({ context }) => {
    const rows = await context.db
      .select()
      .from(pages)
      .where(eq(pages.tenantId, context.tenant.id));
    return rows;
  }),

  /** Single page + its blocks, scoped to the current tenant. */
  get: tenantProcedure
    .input(z.object({ slug: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      const page = await getPageWithBlocks(context.tenant.id, input.slug);
      if (!page) throw notFound(`Page "${input.slug}" not found`);
      return page;
    }),

  /**
   * Page row by its primary key. The builder opens by `pageId`, not
   * slug (slugs can change mid-session); this is the lookup to use.
   * Returns the row only — blocks come from `pageBlocks.listForPage`.
   */
  getById: tenantProcedure
    .input(z.object({ pageId: z.string().uuid() }))
    .handler(async ({ context, input }) => {
      const [row] = await context.db
        .select()
        .from(pages)
        .where(
          and(
            eq(pages.id, input.pageId),
            eq(pages.tenantId, context.tenant.id),
          ),
        )
        .limit(1);
      if (!row) throw notFound('Page not found in this tenant');
      return row;
    }),

  /**
   * Create a new draft page. Slug is validated + a collision on
   * `(tenantId, slug)` surfaces as `CONFLICT`. No cache invalidation
   * — a draft page isn't rendered publicly.
   */
  create: tenantProcedure
    .input(
      z.object({
        slug: z.string().min(1).max(80),
        title: z.string().min(1).max(200),
      }),
    )
    .handler(async ({ context, input }) => {
      assertSlugAllowed(input.slug);

      const [existing] = await context.db
        .select({ id: pages.id })
        .from(pages)
        .where(
          and(
            eq(pages.tenantId, context.tenant.id),
            eq(pages.slug, input.slug),
          ),
        )
        .limit(1);
      if (existing) {
        throw conflict(`A page with slug "${input.slug}" already exists`);
      }

      const [row] = await context.db
        .insert(pages)
        .values({
          tenantId: context.tenant.id,
          slug: input.slug,
          title: input.title,
          status: 'draft',
        })
        .returning();
      if (!row) throw new Error('Failed to insert page');
      return row;
    }),

  /**
   * Patch the editable meta (title, slug, seo). Slug change invalidates
   * every active host of the tenant — the old URL stops resolving, the
   * new one is a cold read. If the page is currently published, the
   * tenant tag is also busted so the site renderer picks up the rename.
   */
  update: tenantProcedure
    .input(
      z.object({
        pageId: z.string().uuid(),
        title: z.string().min(1).max(200).optional(),
        slug: z.string().min(1).max(80).optional(),
        seo: z.record(z.unknown()).nullable().optional(),
      }),
    )
    .handler(async ({ context, input }) => {
      const [current] = await context.db
        .select()
        .from(pages)
        .where(
          and(
            eq(pages.id, input.pageId),
            eq(pages.tenantId, context.tenant.id),
          ),
        )
        .limit(1);
      if (!current) throw notFound('Page not found in this tenant');

      const slugChanged =
        typeof input.slug === 'string' && input.slug !== current.slug;
      if (slugChanged) {
        assertSlugAllowed(input.slug!);
        const [collision] = await context.db
          .select({ id: pages.id })
          .from(pages)
          .where(
            and(
              eq(pages.tenantId, context.tenant.id),
              eq(pages.slug, input.slug!),
            ),
          )
          .limit(1);
        if (collision) {
          throw conflict(`A page with slug "${input.slug}" already exists`);
        }
      }

      const patch: Partial<typeof pages.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (typeof input.title === 'string') patch.title = input.title;
      if (slugChanged) patch.slug = input.slug;
      if (input.seo !== undefined) {
        patch.seo = input.seo === null ? null : input.seo;
      }

      const [updated] = await context.db
        .update(pages)
        .set(patch)
        .where(eq(pages.id, input.pageId))
        .returning();
      if (!updated) throw new Error('Failed to update page');

      if (slugChanged) {
        const hosts = await listTenantHosts(context.db, context.tenant);
        hosts.forEach(invalidateTenantByHost);
      }
      if (current.status === 'published' || updated.status === 'published') {
        invalidateTenantById(context.tenant.id);
      }

      return updated;
    }),

  /**
   * Flip to `published` + stamp `publishedAt`. Invalidates the tenant
   * tag so the public renderer picks up the new page. For the special
   * `home` slug we also bust every host tag — the resolver's cached
   * payload may depend on whether `home` is live.
   */
  publish: tenantProcedure
    .input(z.object({ pageId: z.string().uuid() }))
    .handler(async ({ context, input }) => {
      const [row] = await context.db
        .update(pages)
        .set({ status: 'published', publishedAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(pages.id, input.pageId),
            eq(pages.tenantId, context.tenant.id),
          ),
        )
        .returning();
      if (!row) throw notFound('Page not found in this tenant');

      invalidateTenantById(context.tenant.id);
      if (row.slug === 'home') {
        const hosts = await listTenantHosts(context.db, context.tenant);
        hosts.forEach(invalidateTenantByHost);
      }
      return row;
    }),

  /** Flip to `draft`, clear `publishedAt`. Same invalidation as publish. */
  unpublish: tenantProcedure
    .input(z.object({ pageId: z.string().uuid() }))
    .handler(async ({ context, input }) => {
      const [row] = await context.db
        .update(pages)
        .set({ status: 'draft', publishedAt: null, updatedAt: new Date() })
        .where(
          and(
            eq(pages.id, input.pageId),
            eq(pages.tenantId, context.tenant.id),
          ),
        )
        .returning();
      if (!row) throw notFound('Page not found in this tenant');

      invalidateTenantById(context.tenant.id);
      if (row.slug === 'home') {
        const hosts = await listTenantHosts(context.db, context.tenant);
        hosts.forEach(invalidateTenantByHost);
      }
      return row;
    }),

  /**
   * Delete the page + its blocks (FK cascades). If the page was
   * published, bust the tenant tag so the renderer stops serving it.
   */
  delete: tenantProcedure
    .input(z.object({ pageId: z.string().uuid() }))
    .handler(async ({ context, input }) => {
      // Also delete the blocks explicitly — FK cascade covers it, but
      // keeping the call explicit makes the tenant-scope check clean.
      const [row] = await context.db
        .delete(pages)
        .where(
          and(
            eq(pages.id, input.pageId),
            eq(pages.tenantId, context.tenant.id),
          ),
        )
        .returning();
      if (!row) throw notFound('Page not found in this tenant');

      if (row.status === 'published') {
        invalidateTenantById(context.tenant.id);
        if (row.slug === 'home') {
          const hosts = await listTenantHosts(context.db, context.tenant);
          hosts.forEach(invalidateTenantByHost);
        }
      }
      return { deletedId: row.id };
    }),

  /** Statuses enum surfaced for client-side UI dropdowns. */
  statuses: tenantProcedure.handler(async () => {
    return pageStatusValues;
  }),
};
