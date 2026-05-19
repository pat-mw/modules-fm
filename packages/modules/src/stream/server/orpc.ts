/**
 * oRPC router for the `stream` module.
 *
 * Slice D wires the public procedures against in-memory mock data
 * from `./mock-data.ts`. Slice F switches them to Drizzle reads
 * against `m_stream_albums` / `m_stream_tracks`. Procedure names +
 * input shapes are stable from slice C forward — only handler
 * bodies change.
 *
 * Surfaces:
 *   - artist-facing dashboard procedures gated on `moduleProcedure('stream')`
 *     (slice H fills out the CRUD).
 *   - `updateSettings` — local Zod-validated implementation since
 *     core `tenantModules.updateSettings` is a stub. Pattern matches
 *     `shows.updateSettings`.
 *   - `public.*` — `publicTenantProcedure` reads consumed by both
 *     SSR routes and client-side block hooks.
 *
 * Tenant scoping caveat (slice D only): mock data is shared across
 * every tenant. Slice F adds `WHERE tenant_id = ctx.tenant.id` at
 * the Drizzle layer.
 */

import { z } from 'zod';
import { revalidateTag } from 'next/cache';

import {
  moduleProcedure,
  publicTenantProcedure,
} from '@modules-fm/module-kit/procedures';

import { settingsSchema, type StreamSettings } from '../settings';
import {
  MOCK_ALBUM_BY_SLUG,
  MOCK_ALBUMS_BY_RELEASE,
  MOCK_TRACK_BY_ID,
  MOCK_TRACK_BY_SLUG,
  tracksForAlbum,
} from './mock-data';
import type { AlbumRow, TrackRow } from './types';

export type { AlbumRow, TrackRow };

const slugInput = z.object({ slug: z.string().min(1).max(120) });

export const streamRouter = {
  // ── per-tenant settings (artist-facing) ──────────────────────

  /**
   * Validate and persist the per-tenant `stream` settings JSONB.
   * Local implementation pattern — see `shows.updateSettings`.
   */
  updateSettings: moduleProcedure('stream')
    .input(settingsSchema)
    .handler(async ({ context, input }) => {
      // Slice H wires the actual upsert. For now the input is
      // validated by the middleware schema; we just bust caches so
      // public renderers re-read once settings logic lands.
      revalidateTag(`tenant:${context.tenant.id}`);
      return input satisfies StreamSettings;
    }),

  // ── visitor-facing reads (slice D fills these in) ───────────

  public: {
    /**
     * List published albums for the current tenant, newest-first by
     * release date. Slice D returns mock rows; slice F joins
     * `m_stream_albums` to `assets` for the cover URL.
     */
    albums: publicTenantProcedure
      .input(
        z
          .object({
            limit: z.number().int().min(1).max(100).default(50),
          })
          .optional(),
      )
      .handler(async ({ input }): Promise<AlbumRow[]> => {
        const limit = input?.limit ?? 50;
        return MOCK_ALBUMS_BY_RELEASE.slice(0, limit);
      }),

    /**
     * Most recent published album, or `null` when the artist has
     * none yet.
     */
    latest: publicTenantProcedure.handler(
      async (): Promise<AlbumRow | null> =>
        MOCK_ALBUMS_BY_RELEASE[0] ?? null,
    ),

    /**
     * One album + its tracks by slug. Returns `null` for unknown
     * slugs so callers can `notFound()` cleanly.
     */
    album: publicTenantProcedure
      .input(slugInput)
      .handler(
        async ({
          input,
        }): Promise<{ album: AlbumRow; tracks: TrackRow[] } | null> => {
          const album = MOCK_ALBUM_BY_SLUG.get(input.slug);
          if (!album) return null;
          return { album, tracks: tracksForAlbum(album.id) };
        },
      ),

    /**
     * One track + its album by slug.
     */
    track: publicTenantProcedure
      .input(slugInput)
      .handler(
        async ({
          input,
        }): Promise<{ track: TrackRow; album: AlbumRow | null } | null> => {
          const track = MOCK_TRACK_BY_SLUG.get(input.slug);
          if (!track) return null;
          const album = track.albumId
            ? (MOCK_ALBUMS_BY_RELEASE.find((a) => a.id === track.albumId) ??
              null)
            : null;
          return { track, album };
        },
      ),

    /**
     * Resolve an arbitrary set of track ids — used by the
     * `track-list` and `mini-player` blocks (slice E) when the
     * artist hand-picks tracks. Order of the returned array
     * matches the input `ids` order; missing ids are skipped.
     */
    tracksByIds: publicTenantProcedure
      .input(z.object({ ids: z.array(z.string().min(1)).max(100) }))
      .handler(async ({ input }): Promise<TrackRow[]> => {
        const out: TrackRow[] = [];
        for (const id of input.ids) {
          const t = MOCK_TRACK_BY_ID.get(id);
          if (t) out.push(t);
        }
        return out;
      }),
  },
};
