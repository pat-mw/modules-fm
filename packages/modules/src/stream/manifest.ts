import type { Manifest } from '@modules-fm/module-kit';

/**
 * `stream` — full-feature module for managing an artist's music
 * catalog. Significantly larger in scope than `shows` because it
 * adds an audio asset pipeline and nested resources (tracks belong
 * to albums).
 *
 * Mount path is `/music`, not `/stream` — the slug names the
 * platform capability, the mount path is what visitors see in the
 * URL bar (matches typical artist-site IA: "Music" in the nav).
 *
 * Surfaces this slice declares (skeleton — most are stubs until
 * later slices land their content):
 *   - `blocks: []` — slice E adds `featured-album`,
 *     `latest-release`, `discography-grid`, `track-list`,
 *     `mini-player`. Empty for now.
 *   - `routes.mountPath: '/music'` + one declared page
 *     (`MusicIndex`). Slice E adds `albums/[albumSlug]` +
 *     `tracks/[trackSlug]`.
 *   - `server.orpc: true` — slice D fills in real read procedures
 *     against mock data; slice F switches them to Drizzle reads.
 *   - `settings: true` — placeholder schema in `./settings.ts`,
 *     expanded by slice H (the dashboard manager).
 *
 * Deliberately NOT declared yet:
 *   - `schema.prefix: 'm_stream_'` — slice F adds the Drizzle
 *     tables (`m_stream_albums`, `m_stream_tracks`). Until then
 *     we don't tell the catalog we own tables we haven't created.
 *
 * `version` starts at 1; bumps when a block schema changes
 * breakingly. Snapshotted on insert via `page_blocks.module_version`.
 */
export const manifest = {
  slug: 'stream',
  version: 1,
  name: 'Stream',
  description:
    'Manage your music catalog — upload tracks and artwork, curate them into albums, and surface them on your site.',
  category: 'music',
  capabilities: {
    blocks: [
      'latest-release',
      'featured-album',
      'discography-grid',
      'track-list',
      'mini-player',
    ],
    routes: {
      mountPath: '/music',
      pages: [
        {
          pattern: '',
          page: 'MusicIndex',
          loading: 'MusicIndexSkeleton',
        },
        {
          pattern: 'albums/[albumSlug]',
          page: 'AlbumDetail',
          loading: 'AlbumDetailSkeleton',
        },
        {
          pattern: 'tracks/[trackSlug]',
          page: 'TrackDetail',
          loading: 'TrackDetailSkeleton',
        },
      ],
      // Anonymous share-link resolver. Mounted at `/share/<id>` —
      // outside `/music` so the URL stays short for pasting into
      // messages. Codegen materialises a thin wrapper that gates on
      // `enabledModules.includes('stream')` and adds `/share` to
      // `RESERVED_MOUNT_PATHS` so tenant page slugs can't collide.
      topLevelPages: [
        {
          pattern: 'share/[shareId]',
          page: 'SharePage',
        },
      ],
    },
    server: { orpc: true },
    settings: true,
  },
} as const satisfies Manifest;
