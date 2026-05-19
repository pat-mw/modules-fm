import { notFound } from 'next/navigation';

import { resolveTenant } from '@modules-fm/tenant';

import {
  loadAlbums,
  loadStandaloneTracks,
  loadTracksForAlbum,
} from '../server/queries';
import { getStreamSettings } from '../server/get-settings';
import { MusicIndexClient } from './MusicIndexClient';

/**
 * `/music` — discography page. SSR shell that resolves the tenant and
 * loads catalog data via `queries.ts`; the visual layer is rendered
 * by `MusicIndexClient` against the audio-ui primitives (AlbumCard /
 * TrackRow). All interaction (Play dispatches, navigation) flows
 * through that client island so we don't pay for hydrating the whole
 * page tree.
 *
 * Slice F: reads via `./queries.ts` (Drizzle, tenant-scoped, signed
 * audio URLs). Visitor-facing path → caller tier `'public'`.
 */
export async function MusicIndex({
  params,
}: {
  params: Promise<{ host: string }>;
}) {
  const { host } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant) notFound();

  const albums = await loadAlbums(tenant.id, 'public');
  const latest = albums[0] ?? null;
  const latestTracks = latest
    ? await loadTracksForAlbum(tenant.id, latest.id, 'public')
    : [];
  const standaloneTracks = await loadStandaloneTracks(tenant.id, 'public');

  // Per-album track counts: one query per album would balloon
  // round-trips; cheaper to derive from `latestTracks` for the
  // latest album and rely on a single fan-out for the rest.
  // Slice F's smaller catalogs are fine with N+1 here; if it ever
  // gets hot we lift to a single GROUP BY.
  const albumTrackCounts: Record<string, number> = {};
  albumTrackCounts[latest?.id ?? ''] = latestTracks.length;
  for (const album of albums) {
    if (album.id === latest?.id) continue;
    const tracks = await loadTracksForAlbum(tenant.id, album.id, 'public');
    albumTrackCounts[album.id] = tracks.length;
  }

  const settings = getStreamSettings(tenant);

  return (
    <MusicIndexClient
      artist={tenant.name}
      latest={latest}
      latestTracks={latestTracks}
      albums={albums}
      albumTrackCounts={albumTrackCounts}
      standaloneTracks={standaloneTracks}
      accentTint={settings.accentTint}
    />
  );
}
