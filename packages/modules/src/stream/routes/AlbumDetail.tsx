import { notFound } from 'next/navigation';

import { resolveTenant } from '@modules-fm/tenant';

import { AlbumDetailClient } from './AlbumDetailClient';
import { loadAlbumBySlug, loadAlbums, loadTracksForAlbum } from '../server/queries';
import { getStreamSettings } from '../server/get-settings';

/**
 * `/music/albums/[albumSlug]` — album detail. SSR shell that resolves
 * tenant + album, then hands off to `AlbumDetailClient` which renders
 * the audio-ui StreamWindow + AlbumHeader + TrackRow list +
 * "More by {artist}" rail.
 *
 * Slice F: reads via `./queries.ts`. Visitor-facing path → caller
 * tier `'public'`. `private` albums fall through to `notFound()`.
 */
export async function AlbumDetail({
  params,
}: {
  params: Promise<{ host: string; albumSlug: string }>;
}) {
  const { host, albumSlug } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant) notFound();

  const detail = await loadAlbumBySlug(tenant.id, albumSlug, 'public');
  if (!detail) notFound();
  const { album, tracks } = detail;

  // "More by {artist}" rail — every other public album in the catalog.
  const allPublic = await loadAlbums(tenant.id, 'public');
  const otherAlbums = await Promise.all(
    allPublic
      .filter((a) => a.id !== album.id)
      .map(async (a) => ({
        album: a,
        trackCount: (await loadTracksForAlbum(tenant.id, a.id, 'public')).length,
      })),
  );

  const settings = getStreamSettings(tenant);

  return (
    <AlbumDetailClient
      album={album}
      tracks={tracks}
      artist={tenant.name}
      otherAlbums={otherAlbums}
      accentTint={settings.accentTint}
    />
  );
}
