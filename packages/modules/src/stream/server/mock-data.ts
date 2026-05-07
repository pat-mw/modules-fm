/**
 * In-memory mock catalog for the `stream` module.
 *
 * Slice D: public oRPC procedures resolve from this file. Slice F
 * replaces with Drizzle reads against `m_stream_albums` /
 * `m_stream_tracks`. Procedure return shapes (`AlbumRow`,
 * `TrackRow`) match the eventual table shape so the swap is
 * mechanical (and so block code in slice E compiles unchanged).
 *
 * Tenant scoping note: mock data is **not tenant-scoped** — every
 * tenant sees the same catalog. That's intentional for the slice;
 * slice F adds the `WHERE tenant_id = ctx.tenant.id` filter at the
 * Drizzle layer. Until then the procedures still consume `tenant`
 * via `publicTenantProcedure` so the cache key is per-host.
 *
 * Audio URLs use SoundHelix's public-domain demo set
 * (https://www.soundhelix.com/audio-examples — explicitly free for
 * any use, including commercial). They serve with permissive CORS
 * and decode reliably across browsers, which made them the same
 * choice for the slice B smoke route.
 *
 * Cover URLs use Picsum Photos (free, deterministic seeds → stable
 * images per album).
 */

import type { AlbumRow, TrackRow } from './types';

export const MOCK_ALBUMS: AlbumRow[] = [
  {
    id: 'alb_001',
    slug: 'midnight-static',
    title: 'Midnight Static',
    releaseDate: '2025-09-12',
    genre: 'electronic',
    coverUrl: 'https://picsum.photos/seed/midnight-static/800/800',
    description:
      'Recorded over three weeks in Berlin. A loose collection of late-night sketches built around modular patches and field recordings.',
    externalLinks: {
      spotify: 'https://open.spotify.com/album/example-midnight-static',
      bandcamp: 'https://example.bandcamp.com/album/midnight-static',
    },
    accent: '#22d3a3',
  },
  {
    id: 'alb_002',
    slug: 'paper-lanterns',
    title: 'Paper Lanterns',
    releaseDate: '2024-04-22',
    genre: 'indie folk',
    coverUrl: 'https://picsum.photos/seed/paper-lanterns/800/800',
    description:
      "Acoustic. Mostly. The B-sides got noisy in places and we kept those takes.",
    externalLinks: {
      spotify: 'https://open.spotify.com/album/example-paper-lanterns',
    },
    accent: '#f59e0b',
  },
  {
    id: 'alb_003',
    slug: 'first-light',
    title: 'First Light',
    releaseDate: '2022-11-04',
    genre: 'ambient',
    coverUrl: 'https://picsum.photos/seed/first-light/800/800',
    description:
      'The debut. Long-form pieces designed to be played on repeat in a quiet room.',
    externalLinks: {
      bandcamp: 'https://example.bandcamp.com/album/first-light',
    },
    accent: '#a78bfa',
  },
];

export const MOCK_TRACKS: TrackRow[] = [
  // alb_001 — Midnight Static (5 tracks)
  {
    id: 'trk_001',
    slug: 'pulse',
    albumId: 'alb_001',
    title: 'Pulse',
    durationSec: 372,
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
    coverUrl: 'https://picsum.photos/seed/midnight-static/800/800',
    position: 1,
    accent: null,
  },
  {
    id: 'trk_002',
    slug: 'static',
    albumId: 'alb_001',
    title: 'Static',
    durationSec: 425,
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
    coverUrl: 'https://picsum.photos/seed/midnight-static/800/800',
    position: 2,
    accent: null,
  },
  {
    id: 'trk_003',
    slug: 'low-tide',
    albumId: 'alb_001',
    title: 'Low Tide',
    durationSec: 298,
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
    coverUrl: 'https://picsum.photos/seed/midnight-static/800/800',
    position: 3,
    accent: null,
  },
  {
    id: 'trk_004',
    slug: 'half-light',
    albumId: 'alb_001',
    title: 'Half Light',
    durationSec: 511,
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3',
    coverUrl: 'https://picsum.photos/seed/midnight-static/800/800',
    position: 4,
    accent: null,
  },
  {
    id: 'trk_005',
    slug: 'glow',
    albumId: 'alb_001',
    title: 'Glow',
    durationSec: 384,
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3',
    coverUrl: 'https://picsum.photos/seed/midnight-static/800/800',
    position: 5,
    accent: null,
  },

  // alb_002 — Paper Lanterns (4 tracks)
  {
    id: 'trk_006',
    slug: 'porch-light',
    albumId: 'alb_002',
    title: 'Porch Light',
    durationSec: 218,
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3',
    coverUrl: 'https://picsum.photos/seed/paper-lanterns/800/800',
    position: 1,
    accent: null,
  },
  {
    id: 'trk_007',
    slug: 'paper-lanterns',
    albumId: 'alb_002',
    title: 'Paper Lanterns',
    durationSec: 264,
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-7.mp3',
    coverUrl: 'https://picsum.photos/seed/paper-lanterns/800/800',
    position: 2,
    accent: null,
  },
  {
    id: 'trk_008',
    slug: 'home-by-eleven',
    albumId: 'alb_002',
    title: 'Home by Eleven',
    durationSec: 196,
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3',
    coverUrl: 'https://picsum.photos/seed/paper-lanterns/800/800',
    position: 3,
    accent: null,
  },
  {
    id: 'trk_009',
    slug: 'last-call',
    albumId: 'alb_002',
    title: 'Last Call',
    durationSec: 312,
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-9.mp3',
    coverUrl: 'https://picsum.photos/seed/paper-lanterns/800/800',
    position: 4,
    accent: null,
  },

  // alb_003 — First Light (4 tracks)
  {
    id: 'trk_010',
    slug: 'before-dawn',
    albumId: 'alb_003',
    title: 'Before Dawn',
    durationSec: 624,
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-10.mp3',
    coverUrl: 'https://picsum.photos/seed/first-light/800/800',
    position: 1,
    accent: null,
  },
  {
    id: 'trk_011',
    slug: 'first-light',
    albumId: 'alb_003',
    title: 'First Light',
    durationSec: 712,
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-11.mp3',
    coverUrl: 'https://picsum.photos/seed/first-light/800/800',
    position: 2,
    accent: null,
  },
  {
    id: 'trk_012',
    slug: 'long-shadow',
    albumId: 'alb_003',
    title: 'Long Shadow',
    durationSec: 488,
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-12.mp3',
    coverUrl: 'https://picsum.photos/seed/first-light/800/800',
    position: 3,
    accent: null,
  },
  {
    id: 'trk_013',
    slug: 'noon',
    albumId: 'alb_003',
    title: 'Noon',
    durationSec: 552,
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-13.mp3',
    coverUrl: 'https://picsum.photos/seed/first-light/800/800',
    position: 4,
    accent: null,
  },

  // Standalone (2 tracks, no album)
  {
    id: 'trk_100',
    slug: 'demo-untitled-1',
    albumId: null,
    title: 'Untitled (Demo)',
    durationSec: 144,
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-14.mp3',
    coverUrl: null,
    position: null,
    accent: null,
  },
  {
    id: 'trk_101',
    slug: 'voice-memo-march',
    albumId: null,
    title: 'Voice Memo (March)',
    durationSec: 87,
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-15.mp3',
    coverUrl: null,
    position: null,
    accent: null,
  },
];

/** Newest-first by `releaseDate`. Used by `albums()` and `latest()`. */
export const MOCK_ALBUMS_BY_RELEASE = [...MOCK_ALBUMS].sort(
  (a, b) => b.releaseDate.localeCompare(a.releaseDate),
);

/** Indexed lookups so handlers stay O(1) over O(n) for repeated calls. */
export const MOCK_ALBUM_BY_ID: ReadonlyMap<string, AlbumRow> = new Map(
  MOCK_ALBUMS.map((a) => [a.id, a]),
);
export const MOCK_ALBUM_BY_SLUG: ReadonlyMap<string, AlbumRow> = new Map(
  MOCK_ALBUMS.map((a) => [a.slug, a]),
);
export const MOCK_TRACK_BY_ID: ReadonlyMap<string, TrackRow> = new Map(
  MOCK_TRACKS.map((t) => [t.id, t]),
);
export const MOCK_TRACK_BY_SLUG: ReadonlyMap<string, TrackRow> = new Map(
  MOCK_TRACKS.map((t) => [t.slug, t]),
);

/** All tracks for an album, sorted by `position` asc (nulls last). */
export function tracksForAlbum(albumId: string): TrackRow[] {
  return MOCK_TRACKS.filter((t) => t.albumId === albumId).sort((a, b) => {
    if (a.position == null && b.position == null) return 0;
    if (a.position == null) return 1;
    if (b.position == null) return -1;
    return a.position - b.position;
  });
}
