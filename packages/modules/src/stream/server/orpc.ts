/**
 * oRPC router for the `stream` module.
 *
 * Slice F (this file): handlers swapped from in-memory mock data to
 * Drizzle reads via `./queries.ts`. The shared queries layer also
 * powers the SSR loaders (`./loaders.ts`) so dashboard preview +
 * tenant microsite render the same data.
 *
 * Surfaces (two-tier read model):
 *
 *   - **Top-level reads** (`albums` / `latest` / `album` / `track` /
 *     `tracksByIds`) gated on `moduleProcedure('stream')`. Block
 *     `useData` hooks and Editors hit these from the dashboard,
 *     where the `Host` header is the platform host —
 *     `moduleProcedure` resolves tenancy from the `x-tenant-id`
 *     header set by `<DashboardOrpcProvider>`. Caller tier `'auth'`
 *     → 15min audio TTL, all visibilities exposed.
 *   - **`public.*` mirrors** via `publicTenantProcedure` —
 *     visitor-facing reads. Tenant resolved from the `Host` header.
 *     Caller tier `'public'` → 24h audio TTL, only `visibility =
 *     'public'` rows surfaced.
 *   - `updateSettings` — local Zod-validated implementation since
 *     core `tenantModules.updateSettings` is a stub. Pattern matches
 *     `shows.updateSettings`.
 *   - artist CRUD procedures land in slice H, gated on
 *     `moduleProcedure('stream')`.
 *
 * Audio URL handling: the queries layer pre-bakes `audioUrl` into
 * the response. Block code is unchanged — it consumes the same
 * `TrackRow.audioUrl: string` shape — but now that string is a
 * short-lived signed URL into the private `tenant-audio` bucket.
 */

import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { revalidateTag } from 'next/cache';

import {
  moduleProcedure,
  publicTenantProcedure,
} from '@modules-fm/module-kit/procedures';

import { tenantModules } from '@modules-fm/db/schema/core';

import { streamAlbums, streamShareLinks, streamTracks } from '../schema';
import { settingsSchema } from '../settings';
import {
  loadAlbumBySlug,
  loadAlbums,
  loadAllTracks,
  loadLatestAlbum,
  loadTrackBySlug,
  loadTracksByIds,
} from './queries';
import { listShareLinks } from './share-links';
import type { AlbumRow, TrackRow } from './types';

export type { AlbumRow, TrackRow };

const slugInput = z.object({ slug: z.string().min(1).max(120) });
const albumsInput = z
  .object({
    limit: z.number().int().min(1).max(100).default(50),
  })
  .optional();
const tracksByIdsInput = z.object({
  ids: z.array(z.string().min(1)).max(100),
});

const slugRegex = /^[a-z0-9-]+$/;
const visibilityEnum = z.enum(['public', 'private']);

const albumCreateInput = z.object({
  slug: z.string().min(1).max(120).regex(slugRegex),
  title: z.string().min(1).max(200),
  releaseDate: z.string().date().optional(),
  genre: z.string().max(80).optional(),
  description: z.string().max(10_000).optional(),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#888888'),
  coverAssetId: z.string().uuid().optional(),
  visibility: visibilityEnum.default('public'),
});
const albumUpdateInput = albumCreateInput.partial().extend({
  id: z.string().uuid(),
});

// Real waveform peaks: 140 floats in [0..1] from the
// peak-extractor Web Worker. Optional — picker soft-fails to null
// on decode error; legacy rows render via LCG fallback in
// <Waveform>.
const peaksInput = z.array(z.number().min(0).max(1)).length(140);

const trackCreateInput = z.object({
  slug: z.string().min(1).max(120).regex(slugRegex),
  title: z.string().min(1).max(200),
  albumId: z.string().uuid().optional(),
  position: z.number().int().min(1).max(999).optional(),
  durationSec: z.number().int().min(1).max(99_999).optional(),
  audioAssetId: z.string().uuid().optional(),
  coverAssetId: z.string().uuid().optional(),
  peaks: peaksInput.optional(),
  visibility: visibilityEnum.default('public'),
});
const trackUpdateInput = trackCreateInput.partial().extend({
  id: z.string().uuid(),
});

export const streamRouter = {
  // ── per-tenant settings (artist-facing) ──────────────────────

  /**
   * Validate and persist the per-tenant `stream` settings JSONB.
   * Mirrors `shows.updateSettings` — modules own their own update
   * paths because core `tenantModules.updateSettings` is stubbed
   * (the orpc package can't reach into modules without breaking
   * the dep graph).
   */
  updateSettings: moduleProcedure('stream')
    .input(z.object({ settings: settingsSchema }))
    .handler(async ({ context, input }) => {
      await context.db
        .update(tenantModules)
        .set({ settings: input.settings })
        .where(
          and(
            eq(tenantModules.tenantId, context.tenant.id),
            eq(tenantModules.moduleSlug, 'stream'),
          ),
        );
      // Settings drive public render output (defaultVisibility filter,
      // accentTint surface treatment, footerCredit). Bust both the
      // tenant + per-module tags so visitor caches refetch.
      revalidateTag(`tenant:${context.tenant.id}`);
      revalidateTag(`tenant:${context.tenant.id}:stream`);
      return { ok: true as const, settings: input.settings };
    }),

  // ── artist CRUD (slice H) ─────────────────────────────────────
  //
  // All gated on `moduleProcedure('stream')` — caller must be a
  // member of the tenant + the `stream` module enabled. Mutations
  // bust the public read caches via `revalidateTag` so visitors
  // see updates within the next request.

  albumCreate: moduleProcedure('stream')
    .input(albumCreateInput)
    .handler(async ({ context, input }) => {
      const [row] = await context.db
        .insert(streamAlbums)
        .values({
          tenantId: context.tenant.id,
          slug: input.slug,
          title: input.title,
          releaseDate: input.releaseDate ?? null,
          genre: input.genre ?? null,
          description: input.description ?? null,
          accent: input.accent,
          coverAssetId: input.coverAssetId ?? null,
          visibility: input.visibility,
        })
        .returning();
      revalidateTag(`tenant:${context.tenant.id}:stream`);
      return row;
    }),

  albumUpdate: moduleProcedure('stream')
    .input(albumUpdateInput)
    .handler(async ({ context, input }) => {
      const { id, ...patch } = input;
      const [row] = await context.db
        .update(streamAlbums)
        .set({ ...patch, updatedAt: new Date() })
        .where(
          and(
            eq(streamAlbums.id, id),
            eq(streamAlbums.tenantId, context.tenant.id),
          ),
        )
        .returning();
      if (!row) throw new Error('Album not found');
      revalidateTag(`tenant:${context.tenant.id}:stream`);
      revalidateTag(`tenant:${context.tenant.id}:stream:album:${id}`);
      return row;
    }),

  albumRemove: moduleProcedure('stream')
    .input(z.object({ id: z.string().uuid() }))
    .handler(async ({ context, input }) => {
      // Cascade in the schema deletes child tracks via FK.
      await context.db
        .delete(streamAlbums)
        .where(
          and(
            eq(streamAlbums.id, input.id),
            eq(streamAlbums.tenantId, context.tenant.id),
          ),
        );
      revalidateTag(`tenant:${context.tenant.id}:stream`);
      return { ok: true as const };
    }),

  trackCreate: moduleProcedure('stream')
    .input(trackCreateInput)
    .handler(async ({ context, input }) => {
      const [row] = await context.db
        .insert(streamTracks)
        .values({
          tenantId: context.tenant.id,
          slug: input.slug,
          title: input.title,
          albumId: input.albumId ?? null,
          position: input.position ?? null,
          durationSec: input.durationSec ?? null,
          audioAssetId: input.audioAssetId ?? null,
          coverAssetId: input.coverAssetId ?? null,
          peaksJson: input.peaks ?? null,
          visibility: input.visibility,
        })
        .returning();
      revalidateTag(`tenant:${context.tenant.id}:stream`);
      if (input.albumId) {
        revalidateTag(`tenant:${context.tenant.id}:stream:album:${input.albumId}`);
      }
      return row;
    }),

  trackUpdate: moduleProcedure('stream')
    .input(trackUpdateInput)
    .handler(async ({ context, input }) => {
      const { id, peaks, ...patch } = input;
      const [row] = await context.db
        .update(streamTracks)
        .set({
          ...patch,
          ...(peaks !== undefined ? { peaksJson: peaks } : {}),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(streamTracks.id, id),
            eq(streamTracks.tenantId, context.tenant.id),
          ),
        )
        .returning();
      if (!row) throw new Error('Track not found');
      revalidateTag(`tenant:${context.tenant.id}:stream`);
      if (row.albumId) {
        revalidateTag(`tenant:${context.tenant.id}:stream:album:${row.albumId}`);
      }
      return row;
    }),

  trackRemove: moduleProcedure('stream')
    .input(z.object({ id: z.string().uuid() }))
    .handler(async ({ context, input }) => {
      await context.db
        .delete(streamTracks)
        .where(
          and(
            eq(streamTracks.id, input.id),
            eq(streamTracks.tenantId, context.tenant.id),
          ),
        );
      revalidateTag(`tenant:${context.tenant.id}:stream`);
      return { ok: true as const };
    }),

  /**
   * Drag-reorder for albums in the discography. Single transaction
   * that rewrites every row's `position` sequentially `0, 1, 2…`.
   * Cross-tenant ids are silently filtered by the WHERE clause.
   */
  albumsReorder: moduleProcedure('stream')
    .input(z.object({ ids: z.array(z.string().uuid()).max(500) }))
    .handler(async ({ context, input }) => {
      if (input.ids.length === 0) return { ok: true as const };
      await context.db.transaction(async (tx) => {
        for (let i = 0; i < input.ids.length; i++) {
          const id = input.ids[i]!;
          await tx
            .update(streamAlbums)
            .set({ position: i, updatedAt: new Date() })
            .where(
              and(
                eq(streamAlbums.id, id),
                eq(streamAlbums.tenantId, context.tenant.id),
              ),
            );
        }
      });
      revalidateTag(`tenant:${context.tenant.id}:stream`);
      return { ok: true as const };
    }),

  /**
   * Drag-reorder for tracks within a single album, or across the
   * "singles" group when `albumId` is null. The supplied id list
   * defines the new order. `position` is rewritten `1, 2, 3…` for
   * the listed ids — same convention as `shows.reorder`.
   */
  tracksReorder: moduleProcedure('stream')
    .input(
      z.object({
        albumId: z.string().uuid().nullable(),
        ids: z.array(z.string().uuid()).max(500),
      }),
    )
    .handler(async ({ context, input }) => {
      if (input.ids.length === 0) return { ok: true as const };
      await context.db.transaction(async (tx) => {
        for (let i = 0; i < input.ids.length; i++) {
          const id = input.ids[i]!;
          await tx
            .update(streamTracks)
            .set({ position: i + 1, updatedAt: new Date() })
            .where(
              and(
                eq(streamTracks.id, id),
                eq(streamTracks.tenantId, context.tenant.id),
              ),
            );
        }
      });
      revalidateTag(`tenant:${context.tenant.id}:stream`);
      if (input.albumId) {
        revalidateTag(
          `tenant:${context.tenant.id}:stream:album:${input.albumId}`,
        );
      }
      return { ok: true as const };
    }),

  // ── share links (slice I) ─────────────────────────────────────
  //
  // Anonymous links per `update_16_streaming-spec.md` §6. The
  // resolver route at `app/s/[host]/share/[shareId]/page.tsx`
  // calls `loadShareLink` + `resolveTrack/AlbumShare` directly —
  // it doesn't traverse oRPC. These procedures are
  // dashboard-facing only.

  shareLinks: {
    list: moduleProcedure('stream').handler(async ({ context }) =>
      listShareLinks(context.tenant.id),
    ),

    create: moduleProcedure('stream')
      .input(
        z
          .object({
            scope: z.enum(['track', 'album']),
            trackId: z.string().uuid().optional(),
            albumId: z.string().uuid().optional(),
            label: z.string().max(200).optional(),
            expiresAt: z.string().datetime().optional(),
          })
          .superRefine((val, ctx) => {
            if (val.scope === 'track' && !val.trackId) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: 'trackId is required when scope=track',
                path: ['trackId'],
              });
            }
            if (val.scope === 'album' && !val.albumId) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: 'albumId is required when scope=album',
                path: ['albumId'],
              });
            }
          }),
      )
      .handler(async ({ context, input }) => {
        // Verify the target row belongs to this tenant — defence
        // in depth so a forged trackId can't create a link to
        // another tenant's content.
        if (input.scope === 'track') {
          const [row] = await context.db
            .select({ id: streamTracks.id })
            .from(streamTracks)
            .where(
              and(
                eq(streamTracks.id, input.trackId!),
                eq(streamTracks.tenantId, context.tenant.id),
              ),
            )
            .limit(1);
          if (!row) throw new Error('Track not found in tenant');
        } else {
          const [row] = await context.db
            .select({ id: streamAlbums.id })
            .from(streamAlbums)
            .where(
              and(
                eq(streamAlbums.id, input.albumId!),
                eq(streamAlbums.tenantId, context.tenant.id),
              ),
            )
            .limit(1);
          if (!row) throw new Error('Album not found in tenant');
        }

        const [row] = await context.db
          .insert(streamShareLinks)
          .values({
            tenantId: context.tenant.id,
            scope: input.scope,
            trackId: input.scope === 'track' ? input.trackId : null,
            albumId: input.scope === 'album' ? input.albumId : null,
            label: input.label ?? null,
            expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
          })
          .returning();
        return row;
      }),

    revoke: moduleProcedure('stream')
      .input(z.object({ id: z.string().uuid() }))
      .handler(async ({ context, input }) => {
        const [row] = await context.db
          .update(streamShareLinks)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(streamShareLinks.id, input.id),
              eq(streamShareLinks.tenantId, context.tenant.id),
            ),
          )
          .returning();
        if (!row) throw new Error('Share link not found');
        return row;
      }),
  },

  // ── module-authenticated reads (dashboard-side: useData hooks,
  //    Editors, anything called from inside <DashboardOrpcProvider>)
  //    ────────────────────────────────────────────────────────

  albums: moduleProcedure('stream')
    .input(albumsInput)
    .handler(
      async ({ context, input }): Promise<AlbumRow[]> =>
        loadAlbums(context.tenant.id, 'auth', input?.limit),
    ),

  latest: moduleProcedure('stream').handler(
    async ({ context }): Promise<AlbumRow | null> =>
      loadLatestAlbum(context.tenant.id, 'auth'),
  ),

  album: moduleProcedure('stream')
    .input(slugInput)
    .handler(
      async ({
        context,
        input,
      }): Promise<{ album: AlbumRow; tracks: TrackRow[] } | null> =>
        loadAlbumBySlug(context.tenant.id, input.slug, 'auth'),
    ),

  track: moduleProcedure('stream')
    .input(slugInput)
    .handler(
      async ({
        context,
        input,
      }): Promise<{ track: TrackRow; album: AlbumRow | null } | null> =>
        loadTrackBySlug(context.tenant.id, input.slug, 'auth'),
    ),

  tracksByIds: moduleProcedure('stream')
    .input(tracksByIdsInput)
    .handler(
      async ({ context, input }): Promise<TrackRow[]> =>
        loadTracksByIds(context.tenant.id, input.ids, 'auth'),
    ),

  /**
   * Flat list of every track for the tenant — no `audioAssetId
   * IS NOT NULL` filter. Powers the slice H dashboard Tracks tab
   * + slice I share-link target picker.
   */
  tracksAll: moduleProcedure('stream').handler(
    async ({ context }): Promise<TrackRow[]> =>
      loadAllTracks(context.tenant.id, 'auth'),
  ),

  // ── visitor-facing reads (tenant microsite client) ──────────

  public: {
    albums: publicTenantProcedure
      .input(albumsInput)
      .handler(
        async ({ context, input }): Promise<AlbumRow[]> =>
          loadAlbums(context.tenant.id, 'public', input?.limit),
      ),

    latest: publicTenantProcedure.handler(
      async ({ context }): Promise<AlbumRow | null> =>
        loadLatestAlbum(context.tenant.id, 'public'),
    ),

    album: publicTenantProcedure
      .input(slugInput)
      .handler(
        async ({
          context,
          input,
        }): Promise<{ album: AlbumRow; tracks: TrackRow[] } | null> =>
          loadAlbumBySlug(context.tenant.id, input.slug, 'public'),
      ),

    track: publicTenantProcedure
      .input(slugInput)
      .handler(
        async ({
          context,
          input,
        }): Promise<{ track: TrackRow; album: AlbumRow | null } | null> =>
          loadTrackBySlug(context.tenant.id, input.slug, 'public'),
      ),

    tracksByIds: publicTenantProcedure
      .input(tracksByIdsInput)
      .handler(
        async ({ context, input }): Promise<TrackRow[]> =>
          loadTracksByIds(context.tenant.id, input.ids, 'public'),
      ),
  },
};
