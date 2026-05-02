import { notFound } from 'next/navigation';

import { resolveTenant } from '@modules-fm/tenant';

import {
  MOCK_ALBUMS_BY_RELEASE,
  MOCK_TRACKS,
  tracksForAlbum,
} from '../server/mock-data';
import { getStreamSettings } from '../server/get-settings';
import { MusicIndexClient } from './MusicIndexClient';

/**
 * `/music` — discography page. SSR shell that resolves the tenant and
 * loads mock data; the visual layer is rendered by `MusicIndexClient`
 * against the audio-ui primitives (AlbumCard / TrackRow). All
 * interaction (Play dispatches, navigation) flows through that client
 * island so we don't pay for hydrating the whole page tree.
 *
 * Slice E final: reads via `mock-data` directly (mirrors the `shows`
 * convention). Slice F will move both this and the oRPC procedures
 * behind a shared `queries.ts`.
 */
export async function MusicIndex({
  params,
}: {
  params: Promise<{ host: string }>;
}) {
  const { host } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant) notFound();

  const albums = MOCK_ALBUMS_BY_RELEASE;
  const latest = albums[0] ?? null;
  const latestTracks = latest ? tracksForAlbum(latest.id) : [];
  const standaloneTracks = MOCK_TRACKS.filter((t) => t.albumId === null);
  const albumTrackCounts = Object.fromEntries(
    albums.map((a) => [a.id, tracksForAlbum(a.id).length]),
  );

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
