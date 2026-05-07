import { notFound } from 'next/navigation';

import { resolveTenant } from '@modules-fm/tenant';

import { TrackDetailClient } from './TrackDetailClient';
import { loadTrackBySlug } from '../server/queries';
import { getStreamSettings } from '../server/get-settings';

/**
 * `/music/tracks/[trackSlug]` — single-track focus page. Renders the
 * audio-ui `<SingleHeader>` (cover-mode by default; video-modes wire
 * through but stay inert until `track.videoUrl` lands in slice F-G).
 *
 * Slice F: reads via `./queries.ts`. Visitor-facing path → caller
 * tier `'public'`. `private` tracks fall through to `notFound()`.
 */
export async function TrackDetail({
  params,
}: {
  params: Promise<{ host: string; trackSlug: string }>;
}) {
  const { host, trackSlug } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant) notFound();

  const detail = await loadTrackBySlug(tenant.id, trackSlug, 'public');
  if (!detail) notFound();
  const { track, album } = detail;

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
