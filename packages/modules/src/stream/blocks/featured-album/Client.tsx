'use client';

import { AlbumCard, TrackRow, useAudioStore } from '@modules-fm/ui/audio';
import { useRouter } from 'next/navigation';

import { trackRowsToTracks } from '../../client/track-mapper';
import type { AlbumRow, TrackRow as ApiTrackRow } from '../../server/types';
import type { FeaturedAlbumConfig } from './schema';

function formatDurationSec(seconds: number | null): string {
  if (seconds == null) return '—';
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}

/**
 * Client island that wires `<AlbumCard variant="feature">` to the audio
 * store + router. Wraps the same primitive the public `/music` route's
 * latest-release section uses, so the in-builder block and the route
 * share visual language.
 *
 * `config.showTracklist` appends a flat `<TrackRow>` list under the
 * card — clicking a row queues + plays from that index.
 */
export function FeaturedAlbumClient({
  config,
  album,
  tracks,
  artist,
}: {
  config: FeaturedAlbumConfig;
  album: AlbumRow;
  tracks: ApiTrackRow[];
  artist: string;
}) {
  const router = useRouter();
  const setQueueAndPlay = useAudioStore((s) => s.setQueueAndPlay);
  const togglePlay = useAudioStore((s) => s.togglePlay);
  const currentTrack = useAudioStore((s) => s.currentTrack);
  const isPlaying = useAudioStore((s) => s.isPlaying);

  const audioTracks = trackRowsToTracks(tracks, { album, artist });

  const onPlay = () => {
    if (audioTracks.length === 0) return;
    void setQueueAndPlay(audioTracks, 0);
  };
  const onOpen = () => router.push(`/music/albums/${album.slug}`);

  return (
    <div className="flex flex-col gap-5">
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
        onPlay={tracks.length > 0 ? onPlay : undefined}
        onOpen={onOpen}
      />
      {config.showTracklist && tracks.length > 0 ? (
        <div className="-mx-3 flex flex-col">
          {tracks.map((t, i) => (
            <TrackRow
              key={t.id}
              idx={i + 1}
              title={t.title}
              duration={formatDurationSec(t.durationSec)}
              accent={album.accent}
              active={currentTrack?.id === t.id}
              playing={isPlaying && currentTrack?.id === t.id}
              onClick={() => {
                if (currentTrack?.id === t.id) {
                  togglePlay();
                } else {
                  void setQueueAndPlay(audioTracks, i);
                }
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
