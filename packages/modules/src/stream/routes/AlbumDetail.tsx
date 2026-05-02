import { notFound } from 'next/navigation';

import { resolveTenant } from '@modules-fm/tenant';

import { AlbumDetailClient } from './AlbumDetailClient';
import { MOCK_ALBUM_BY_SLUG, tracksForAlbum } from '../server/mock-data';

/**
 * `/music/albums/[albumSlug]` — album detail. SSR shell that resolves
 * tenant + album, then hands off to `AlbumDetailClient` to render the
 * audio-ui `AlbumHeader` + `TrackRow` list.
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

  return (
    <AlbumDetailClient album={album} tracks={tracks} artist={tenant.name} />
  );
}
