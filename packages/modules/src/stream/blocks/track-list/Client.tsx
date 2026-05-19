'use client';

import { TrackRow, useAudioStore } from '@modules-fm/ui/audio';

import { trackRowsToTracks } from '../../client/track-mapper';
import type { TrackRow as ApiTrackRow } from '../../server/types';
import type { TrackListConfig } from './schema';

function formatDurationSec(seconds: number | null): string {
  if (seconds == null) return '—';
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}

/**
 * Renders the picked tracks as a flat list of `<TrackRow>`s. Clicking a
 * row sets the queue starting at that row's index — playback continues
 * down the list automatically.
 *
 * `media` was an `<AudioTrackList>` knob in the old vendored player. We
 * now compose against `<TrackRow>` directly; the prop is kept so the
 * block schema stays stable but is currently a no-op (slice F can wire
 * it back to a thumbnail-vs-index variant on `<TrackRow>` if needed).
 */
export function TrackListClient({
  tracks,
  artist,
  media: _media,
}: {
  tracks: ApiTrackRow[];
  artist: string;
  media: TrackListConfig['media'];
}) {
  const setQueueAndPlay = useAudioStore((s) => s.setQueueAndPlay);
  const togglePlay = useAudioStore((s) => s.togglePlay);
  const currentTrack = useAudioStore((s) => s.currentTrack);
  const isPlaying = useAudioStore((s) => s.isPlaying);

  const audioTracks = trackRowsToTracks(tracks, { artist });

  return (
    <div className="-mx-3 flex flex-col">
      {tracks.map((t, i) => (
        <TrackRow
          key={t.id}
          idx={i + 1}
          title={t.title}
          duration={formatDurationSec(t.durationSec)}
          active={currentTrack?.id === t.id}
          playing={isPlaying && currentTrack?.id === t.id}
          onClick={() => {
            if (currentTrack?.id === t.id) {
              togglePlay();
            } else {
              setQueueAndPlay(audioTracks, i);
            }
          }}
        />
      ))}
    </div>
  );
}
