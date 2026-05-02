import { notFound } from 'next/navigation';

import { resolveTenant } from '@modules-fm/tenant';

import { AlbumDetailClient } from './AlbumDetailClient';
import {
  MOCK_ALBUMS_BY_RELEASE,
  MOCK_ALBUM_BY_SLUG,
  tracksForAlbum,
} from '../server/mock-data';
import { getStreamSettings } from '../server/get-settings';

/**
 * `/music/albums/[albumSlug]` — album detail. SSR shell that resolves
 * tenant + album, then hands off to `AlbumDetailClient` which renders
 * the audio-ui StreamWindow + AlbumHeader + TrackRow list +
 * "More by {artist}" rail.
 */
export async function AlbumDetail({
  params,
}: {
  params: Promise<{ host: string; albumSlug: string }>;
}) {
  const { host, albumSlug } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant) notFound();

  const album = MOCK_ALBUM_BY_SLUG.get(albumSlug);
  if (!album) notFound();
  const tracks = tracksForAlbum(album.id);

  // "More by {artist}" rail — every other album in the catalog.
  // Slice F can replace with a tenant-scoped query that excludes
  // unpublished albums.
  const otherAlbums = MOCK_ALBUMS_BY_RELEASE.filter(
    (a) => a.id !== album.id,
  ).map((a) => ({ album: a, trackCount: tracksForAlbum(a.id).length }));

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
