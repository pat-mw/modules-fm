import { notFound } from 'next/navigation';

import { resolveTenant } from '@modules-fm/tenant';

import { TrackDetailClient } from './TrackDetailClient';
import { MOCK_ALBUM_BY_ID, MOCK_TRACK_BY_SLUG } from '../server/mock-data';
import { getStreamSettings } from '../server/get-settings';

/**
 * `/music/tracks/[trackSlug]` — single-track focus page. Renders the
 * audio-ui `<SingleHeader>` (cover-mode by default; video-modes wire
 * through but stay inert until `track.videoUrl` lands in slice F-G).
 */
export async function TrackDetail({
  params,
}: {
  params: Promise<{ host: string; trackSlug: string }>;
}) {
  const { host, trackSlug } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant) notFound();

  const track = MOCK_TRACK_BY_SLUG.get(trackSlug);
  if (!track) notFound();
  const album = track.albumId
    ? (MOCK_ALBUM_BY_ID.get(track.albumId) ?? null)
    : null;

  const settings = getStreamSettings(tenant);

  return (
    <TrackDetailClient
      track={track}
      album={album}
      artist={tenant.name}
      accentTint={settings.accentTint}
    />
  );
}
