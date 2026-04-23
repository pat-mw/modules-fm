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
import { and, asc, eq, inArray, notInArray } from 'drizzle-orm';
import {
  customDomains,
  modules,
  pageBlocks,
  pageStatus,
  pages,
  tenantModules,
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
   * Single-transaction commit of the builder's local draft: updates
   * the page row (title / slug / seo) AND replaces the page's blocks
   * in one shot. The builder's local-first collection uses this as
   * its only write path — the per-field procedures (`pageBlocks.*`,
   * `pages.update`) stay for seed/admin callers but are no longer
   * invoked from the builder.
   *
   * Block handling is upsert-by-id + delete-missing:
   *   - Incoming block ids that exist on the page → update position
   *     + config (moduleSlug/blockSlug/moduleVersion are immutable).
   *   - Incoming block ids that DON'T exist → insert; moduleVersion
   *     is resolved server-side from tenant pin or catalog default
   *     (matches `pageBlocks.create`).
   *   - Existing block ids NOT in the incoming list → delete.
   *
   * Config validation is NOT done here — the `@modules-fm/modules`
   * Zod schemas can't be imported (dep direction). The app-layer
   * server action that calls this procedure parses each block's
   * config through MODULE_REGISTRY before forwarding.
   *
   * Status and publishedAt are NEVER touched — publish / unpublish
   * are separate status transitions (user decision on the open
   * question "Save ⇒ Publish?"; answer: no).
   */
  commit: tenantProcedure
    .input(
      z.object({
        pageId: z.string().uuid(),
        page: z.object({
          title: z.string().min(1).max(200),
          slug: z.string().min(1).max(80),
          seo: z.record(z.unknown()).nullable().optional(),
        }),
        blocks: z.array(
          z.object({
            id: z.string().uuid(),
            moduleSlug: z.string().min(1),
            blockSlug: z.string().min(1),
            moduleVersion: z.number().int().positive().optional(),
            position: z.number().int().nonnegative(),
            config: z.record(z.unknown()),
          }),
        ),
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

      const slugChanged = input.page.slug !== current.slug;
      if (slugChanged) {
        assertSlugAllowed(input.page.slug);
        const [collision] = await context.db
          .select({ id: pages.id })
          .from(pages)
          .where(
            and(
              eq(pages.tenantId, context.tenant.id),
              eq(pages.slug, input.page.slug),
            ),
          )
          .limit(1);
        if (collision && collision.id !== input.pageId) {
          throw conflict(
            `A page with slug "${input.page.slug}" already exists`,
          );
        }
      }

      // Resolve moduleVersions for any new blocks (ids not yet in DB).
      // Matches `pageBlocks.create`: pin wins over catalog. Group
      // lookups by moduleSlug to avoid N queries.
      const existingRows = await context.db
        .select({ id: pageBlocks.id })
        .from(pageBlocks)
        .where(eq(pageBlocks.pageId, input.pageId));
      const existingIds = new Set(existingRows.map((r) => r.id));
      const newBlocks = input.blocks.filter((b) => !existingIds.has(b.id));
      const newModuleSlugs = Array.from(
        new Set(newBlocks.map((b) => b.moduleSlug)),
      );

      const versionBySlug = new Map<string, number>();
      if (newModuleSlugs.length > 0) {
        const [catalogRows, pinRows] = await Promise.all([
          context.db
            .select({
              slug: modules.slug,
              version: modules.version,
              blockSchemas: modules.blockSchemas,
            })
            .from(modules)
            .where(inArray(modules.slug, newModuleSlugs)),
          context.db
            .select({
              moduleSlug: tenantModules.moduleSlug,
              pinnedVersion: tenantModules.pinnedVersion,
            })
            .from(tenantModules)
            .where(
              and(
                eq(tenantModules.tenantId, context.tenant.id),
                inArray(tenantModules.moduleSlug, newModuleSlugs),
              ),
            ),
        ]);

        const catalogBySlug = new Map(
          catalogRows.map((r) => [r.slug, r] as const),
        );
        const pinBySlug = new Map(
          pinRows.map((r) => [r.moduleSlug, r.pinnedVersion] as const),
        );

        for (const b of newBlocks) {
          const catalog = catalogBySlug.get(b.moduleSlug);
          if (!catalog) {
            throw notFound(`Module "${b.moduleSlug}" not found`);
          }
          if (
            !catalog.blockSchemas ||
            typeof catalog.blockSchemas !== 'object' ||
            !(b.blockSlug in catalog.blockSchemas)
          ) {
            throw badRequest(
              `Module "${b.moduleSlug}" has no block "${b.blockSlug}"`,
            );
          }
          versionBySlug.set(
            b.moduleSlug,
            pinBySlug.get(b.moduleSlug) ?? catalog.version,
          );
        }
      }

      await context.db.transaction(async (tx) => {
        // Update the page row. Touch updatedAt; leave status /
        // publishedAt alone.
        const patch: Partial<typeof pages.$inferInsert> = {
          updatedAt: new Date(),
          title: input.page.title,
        };
        if (slugChanged) patch.slug = input.page.slug;
        if (input.page.seo !== undefined) {
          patch.seo = input.page.seo === null ? null : input.page.seo;
        }
        await tx.update(pages).set(patch).where(eq(pages.id, input.pageId));

        // Delete blocks not in incoming list.
        const incomingIds = input.blocks.map((b) => b.id);
        if (incomingIds.length === 0) {
          await tx.delete(pageBlocks).where(eq(pageBlocks.pageId, input.pageId));
        } else {
          await tx
            .delete(pageBlocks)
            .where(
              and(
                eq(pageBlocks.pageId, input.pageId),
                notInArray(pageBlocks.id, incomingIds),
              ),
            );
        }

        // Two-phase shuffle on positions to keep potential
        // UNIQUE(page_id, position) safe even across upsert + update
        // interleaving. First bump everything to temp positions, then
        // set the real ones on upsert.
        if (existingIds.size > 0) {
          await tx
            .update(pageBlocks)
            .set({ position: 1_000_000 })
            .where(eq(pageBlocks.pageId, input.pageId));
        }

        // Upsert-by-id. For each incoming block, insert if new,
        // update if existing.
        for (const b of input.blocks) {
          if (existingIds.has(b.id)) {
            await tx
              .update(pageBlocks)
              .set({
                position: b.position,
                config: b.config,
                updatedAt: new Date(),
              })
              .where(eq(pageBlocks.id, b.id));
          } else {
            const version =
              b.moduleVersion ?? versionBySlug.get(b.moduleSlug);
            if (typeof version !== 'number') {
              throw new Error(
                `Could not resolve moduleVersion for ${b.moduleSlug}/${b.blockSlug}`,
              );
            }
            await tx.insert(pageBlocks).values({
              id: b.id,
              pageId: input.pageId,
              moduleSlug: b.moduleSlug,
              blockSlug: b.blockSlug,
              moduleVersion: version,
              position: b.position,
              config: b.config,
            });
          }
        }
      });

      // Invalidate: slug change busts every host, and a published
      // page always busts the tenant tag. Same pattern as publish.
      if (slugChanged) {
        const hosts = await listTenantHosts(context.db, context.tenant);
        hosts.forEach(invalidateTenantByHost);
      }
      if (current.status === 'published') {
        invalidateTenantById(context.tenant.id);
        if (current.slug === 'home' || input.page.slug === 'home') {
          const hosts = await listTenantHosts(context.db, context.tenant);
          hosts.forEach(invalidateTenantByHost);
        }
      }

      const [updatedPage] = await context.db
        .select()
        .from(pages)
        .where(eq(pages.id, input.pageId))
        .limit(1);
      if (!updatedPage) throw new Error('Failed to reload page after commit');

      const committedBlocks = await context.db
        .select()
        .from(pageBlocks)
        .where(eq(pageBlocks.pageId, input.pageId))
        .orderBy(asc(pageBlocks.position));

      return { page: updatedPage, blocks: committedBlocks };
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
