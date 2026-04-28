/**
 * oRPC router for the `shows` module.
 *
 * Surfaces:
 *   - artist CRUD via `moduleProcedure('shows')` — gated on
 *     `tenant_modules` enabling. Mutations bust the relevant cache
 *     tags so public renderers pick up the change.
 *   - `reorder` — applies a full O(n) rebalance on the supplied id
 *     order. Wrapped in a transaction so partial failures don't
 *     leave inconsistent positions.
 *   - `updateSettings` — local Zod-validated implementation, since
 *     core `tenantModules.updateSettings` is stubbed (deferred per
 *     `mvp-surfaces/update_03.md`'s dep-boundary discussion). The
 *     module that ships `settingsSchema` is the one to validate it.
 *   - `public.listUpcoming` / `public.getBySlug` via
 *     `publicTenantProcedure` — kept on the router as a stable
 *     external API surface, even though the SSR public-routes path
 *     calls the direct-Drizzle queries instead (in `./queries.ts`).
 *
 * Cache tag strategy:
 *   - `tenant:{id}` busted on every mutation. Catches the platform-
 *     level resolver caches.
 *   - `tenant:{id}:shows` busted on every shows mutation. Both
 *     `unstable_cache`-wrapped public renderers tag with this.
 *   - `tenant:{id}:shows:{showId}` busted on `update` and `remove`
 *     for the single-show detail page + featured-show block.
 */

import { revalidateTag } from 'next/cache';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import {
  moduleProcedure,
  publicTenantProcedure,
} from '@modules-fm/module-kit/procedures';
import { tenantModules } from '@modules-fm/db/schema/core';
import { loadAsset } from '@modules-fm/db/storage/server';
import { notFound } from '@modules-fm/orpc';

import { shows } from '../schema';
import { settingsSchema } from '../settings';
import {
  loadShowById,
  loadShowBySlug,
  loadUpcomingShows,
} from './queries';

/**
 * URL-safe slug regex: lowercase / digits / hyphens only, can't
 * start or end with a hyphen, 1–80 chars. Matches the platform's
 * reserved-subdomain regex shape (architecture §13).
 */
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;

const createInput = z.object({
  slug: z
    .string()
    .regex(SLUG_RE, 'lowercase letters, numbers, hyphens; 1–80 chars')
    .max(80),
  title: z.string().min(1).max(200),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().optional().nullable(),
  venue: z.string().min(1).max(200),
  city: z.string().min(1).max(100),
  country: z.string().max(100).optional().nullable(),
  description: z.string().max(10_000).optional().nullable(),
  ticketUrl: z.string().url().max(2048).optional().nullable(),
  coverAssetId: z.string().uuid().optional().nullable(),
});

const updateInput = createInput.partial().extend({ id: z.string().uuid() });

function bustShowsTags(tenantId: string, showId?: string) {
  revalidateTag(`tenant:${tenantId}`);
  revalidateTag(`tenant:${tenantId}:shows`);
  if (showId) revalidateTag(`tenant:${tenantId}:shows:${showId}`);
}

export const showsRouter = {
  // ── artist CRUD (dashboard) ──────────────────────────────────

  /**
   * Create a show. Position is computed as `max(position) + 1` so
   * new shows always append to the end of the artist's manual order;
   * the composite sort `(position, starts_at)` then puts them in
   * the right slot regardless of date.
   */
  create: moduleProcedure('shows')
    .input(createInput)
    .handler(async ({ context, input }) => {
      const [maxRow] = await context.db
        .select({
          nextPosition: sql<number>`coalesce(max(${shows.position}), 0) + 1`,
        })
        .from(shows)
        .where(eq(shows.tenantId, context.tenant.id));
      const nextPosition = maxRow?.nextPosition ?? 1;

      const [row] = await context.db
        .insert(shows)
        .values({
          tenantId: context.tenant.id,
          slug: input.slug,
          title: input.title,
          startsAt: input.startsAt,
          endsAt: input.endsAt ?? null,
          venue: input.venue,
          city: input.city,
          country: input.country ?? null,
          description: input.description ?? null,
          ticketUrl: input.ticketUrl ?? null,
          coverAssetId: input.coverAssetId ?? null,
          position: nextPosition,
        })
        .returning();

      bustShowsTags(context.tenant.id);
      return row;
    }),

  /**
   * Update a show. Tenant-scoped; missing rows or rows from another
   * tenant return NOT_FOUND. Doesn't update `position` — that's the
   * `reorder` procedure's job.
   */
  update: moduleProcedure('shows')
    .input(updateInput)
    .handler(async ({ context, input }) => {
      const { id, ...patch } = input;
      // Filter undefined so partial updates don't blank columns.
      const next: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(patch)) {
        if (v !== undefined) next[k] = v;
      }
      next.updatedAt = new Date();

      const [row] = await context.db
        .update(shows)
        .set(next)
        .where(and(eq(shows.id, id), eq(shows.tenantId, context.tenant.id)))
        .returning();
      if (!row) throw notFound('Show not found');

      bustShowsTags(context.tenant.id, row.id);
      return row;
    }),

  /**
   * Soft-fail-friendly delete: returns `{ ok: true }` even if the row
   * was already gone. Cover-asset cleanup is best-effort — see the
   * v1 known limitation around orphaned assets.
   */
  remove: moduleProcedure('shows')
    .input(z.object({ id: z.string().uuid() }))
    .handler(async ({ context, input }) => {
      await context.db
        .delete(shows)
        .where(
          and(eq(shows.id, input.id), eq(shows.tenantId, context.tenant.id)),
        );
      bustShowsTags(context.tenant.id, input.id);
      return { ok: true as const };
    }),

  /**
   * Artist-side list. Default excludes past shows; pass
   * `{ includePast: true }` to load everything (used by the
   * dashboard Manager and the featured-show Editor's picker).
   */
  list: moduleProcedure('shows')
    .input(
      z
        .object({
          includePast: z.boolean().default(false),
        })
        .optional(),
    )
    .handler(async ({ context, input }) => {
      if (input?.includePast) {
        return context.db
          .select()
          .from(shows)
          .where(eq(shows.tenantId, context.tenant.id))
          .orderBy(shows.position, shows.startsAt);
      }
      return loadUpcomingShows(context.tenant.id);
    }),

  /**
   * Same shape as `list({ includePast: false })` plus each row gets
   * its cover asset's `storageKey` resolved (or `null` when the show
   * has no cover or the asset row is gone). Fed by the
   * `upcoming-shows` block's client-side `useData` hook so the
   * canvas + preview renderers can paint the per-row thumbnail
   * identically to the public site (which uses
   * `loadUpcomingShowsBlockData` server-side).
   *
   * Separate procedure rather than a flag on `list` to keep the
   * existing `Show[]` return shape stable for Manager.tsx and
   * FeaturedShowEditor.tsx callers.
   */
  listUpcomingWithCovers: moduleProcedure('shows')
    .input(
      z
        .object({
          limit: z.number().int().min(1).max(50).default(10),
        })
        .optional(),
    )
    .handler(async ({ context, input }) => {
      const limit = input?.limit ?? 10;
      const rows = await loadUpcomingShows(context.tenant.id, limit);
      return Promise.all(
        rows.map(async (show) => {
          let coverStorageKey: string | null = null;
          if (show.coverAssetId) {
            const asset = await loadAsset(context.tenant.id, show.coverAssetId);
            coverStorageKey = asset?.storageKey ?? null;
          }
          return { ...show, coverStorageKey };
        }),
      );
    }),

  /** Fetch one show by id, scoped to the caller's tenant. */
  get: moduleProcedure('shows')
    .input(z.object({ id: z.string().uuid() }))
    .handler(async ({ context, input }) => {
      return loadShowById(context.tenant.id, input.id);
    }),

  /**
   * Fetch a show plus its cover asset's storageKey in one round-trip.
   * Mirrors the join in `loadFeaturedShowBlockData` so the
   * client-side `useData` hook on the `featured-show` block can
   * render the hero band identically to the server-side path. Returns
   * `null` when the show is missing; `coverStorageKey` is `null` when
   * the show has no cover or the asset row is gone.
   */
  getWithCover: moduleProcedure('shows')
    .input(z.object({ id: z.string().uuid() }))
    .handler(async ({ context, input }) => {
      const show = await loadShowById(context.tenant.id, input.id);
      if (!show) return null;
      let coverStorageKey: string | null = null;
      if (show.coverAssetId) {
        const asset = await loadAsset(context.tenant.id, show.coverAssetId);
        coverStorageKey = asset?.storageKey ?? null;
      }
      return { show, coverStorageKey };
    }),

  /**
   * Drag-reorder. Takes the desired id order and rewrites every
   * row's position sequentially `1, 2, 3, …`. The transaction
   * guards partial failures — a half-applied reorder is invalid
   * state.
   *
   * Cross-tenant ids are silently ignored (the WHERE clause filters
   * them out); the transaction still commits the rest. Worst case:
   * a forged id leaves one valid show with an unchanged position.
   */
  reorder: moduleProcedure('shows')
    .input(z.object({ ids: z.array(z.string().uuid()).max(500) }))
    .handler(async ({ context, input }) => {
      if (input.ids.length === 0) return { ok: true as const };
      await context.db.transaction(async (tx) => {
        for (let i = 0; i < input.ids.length; i++) {
          const id = input.ids[i]!;
          await tx
            .update(shows)
            .set({ position: i + 1, updatedAt: new Date() })
            .where(
              and(eq(shows.id, id), eq(shows.tenantId, context.tenant.id)),
            );
        }
      });
      bustShowsTags(context.tenant.id);
      return { ok: true as const };
    }),

  /**
   * Update per-tenant settings. Validates the input against the
   * module's own `settingsSchema` (Zod) and writes to
   * `tenant_modules.settings`. Exists here because the core
   * `tenantModules.updateSettings` procedure is stubbed (the orpc
   * package can't reach into modules without breaking the dep
   * graph). Each module-with-settings ships its own update path.
   */
  updateSettings: moduleProcedure('shows')
    .input(z.object({ settings: settingsSchema }))
    .handler(async ({ context, input }) => {
      await context.db
        .update(tenantModules)
        .set({ settings: input.settings })
        .where(
          and(
            eq(tenantModules.tenantId, context.tenant.id),
            eq(tenantModules.moduleSlug, 'shows'),
          ),
        );
      // Settings can affect public output (showPastShows, timezone-
      // formatted dates) so bust the host-level tags too — match the
      // pattern in core `tenantModules.enable/disable`.
      bustShowsTags(context.tenant.id);
      return { ok: true as const, settings: input.settings };
    }),

  // ── public API (visitor-facing) ──────────────────────────────

  public: {
    /**
     * Public listing of upcoming shows. Used by external API
     * consumers; SSR routes go through the direct-Drizzle helpers
     * for cache control.
     */
    listUpcoming: publicTenantProcedure
      .input(
        z
          .object({
            limit: z.number().int().min(1).max(50).default(10),
          })
          .optional(),
      )
      .handler(async ({ context, input }) => {
        return loadUpcomingShows(context.tenant.id, input?.limit ?? 10);
      }),

    /** Public single-show fetch by tenant-scoped slug. */
    getBySlug: publicTenantProcedure
      .input(z.object({ slug: z.string() }))
      .handler(async ({ context, input }) => {
        const row = await loadShowBySlug(context.tenant.id, input.slug);
        if (!row) throw notFound('Show not found');
        return row;
      }),
  },
};

