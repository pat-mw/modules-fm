'use client';

import { AlbumCard, useAudioStore } from '@modules-fm/ui/audio';
import { useRouter } from 'next/navigation';

import { trackRowsToTracks } from '../../client/track-mapper';
import type { AlbumRow, TrackRow } from '../../server/types';
import type { LatestReleaseConfig } from './schema';

/**
 * Client island around `<AlbumCard variant="feature">`. The
 * `cta` config picks which buttons surface:
 *   - `play` → only the Play button
 *   - `open` → only the Open-album button
 *   - `both` → both
 *
 * Implemented by conditionally passing `onPlay` / `onOpen` to
 * `<AlbumCard>` — the primitive only renders the corresponding
 * button when the handler is present.
 */
export function LatestReleaseClient({
  config,
  album,
  tracks,
  artist,
}: {
  config: LatestReleaseConfig;
  album: AlbumRow;
  tracks: TrackRow[];
  artist: string;
}) {
  const router = useRouter();
  const setQueueAndPlay = useAudioStore((s) => s.setQueueAndPlay);
  const audioTracks = trackRowsToTracks(tracks, { album, artist });

  const showPlay =
    (config.cta === 'play' || config.cta === 'both') && audioTracks.length > 0;
  const showOpen = config.cta === 'open' || config.cta === 'both';

  return (
    <AlbumCard
      variant="feature"
      album={{
        id: album.id,
        name: album.title,
        artist,
        cover: album.coverUrl,
        accent: album.accent,
        trackCount: tracks.length || undefined,
        lastUpdated: album.releaseDate.slice(0, 7),
        label: album.title.toUpperCase(),
      }}
      onPlay={showPlay ? () => void setQueueAndPlay(audioTracks, 0) : undefined}
      onOpen={showOpen ? () => router.push(`/music/albums/${album.slug}`) : undefined}
    />
  );
}
