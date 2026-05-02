'use client';

import { AudioTrackList, useAudioStore } from '@modules-fm/audio-ui';

import { trackRowsToTracks } from '../../client/track-mapper';
import type { TrackRow } from '../../server/types';
import type { TrackListConfig } from './schema';

/**
 * Mounts an `<AudioTrackList>` over a controlled list. Clicking a row
 * sets the queue starting at that row's index — playback continues
 * down the list automatically.
 */
export function TrackListClient({
  tracks,
  artist,
  media,
}: {
  tracks: TrackRow[];
  artist: string;
  media: TrackListConfig['media'];
}) {
  const setQueueAndPlay = useAudioStore((s) => s.setQueueAndPlay);
  const audioTracks = trackRowsToTracks(tracks, { artist });

  return (
    <AudioTrackList
      tracks={audioTracks}
      mode="static"
      media={media}
      actions="play-pause"
      onTrackSelect={(index) => {
        void setQueueAndPlay(audioTracks, index);
      }}
    />
  );
}
