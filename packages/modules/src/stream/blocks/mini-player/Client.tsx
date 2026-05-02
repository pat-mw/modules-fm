'use client';

import { useEffect, useRef } from 'react';

import {
  AudioPlayer,
  AudioPlayerControlBar,
  AudioPlayerControlGroup,
  AudioPlayerPlay,
  AudioPlayerSeekBar,
  AudioPlayerSkipBack,
  AudioPlayerSkipForward,
  AudioPlayerTimeDisplay,
  AudioPlayerVolume,
  useAudioStore,
} from '@modules-fm/audio-ui';

import { trackRowsToTracks } from '../../client/track-mapper';
import type { AlbumRow, TrackRow } from '../../server/types';
import type { MiniPlayerBlockConfig } from './schema';

/**
 * Inline player block. Distinct from the global persistent mini-
 * player (which lives in `s/[host]/layout.tsx`'s `<StreamShell>`)
 * — this one renders inside the page and starts playback for the
 * configured source on mount when `autoPlay` is true.
 *
 * Composes against the parent `AudioProvider` rather than self-
 * provisioning a second one (no `tracks` prop on `<AudioPlayer>`),
 * so play state stays in sync with the persistent mini-player.
 */
export function MiniPlayerBlockClient({
  config,
  tracks,
  album,
  artist,
}: {
  config: MiniPlayerBlockConfig;
  tracks: TrackRow[];
  album: AlbumRow | null;
  artist: string;
}) {
  const setQueueAndPlay = useAudioStore((s) => s.setQueueAndPlay);
  const setQueue = useAudioStore((s) => s.setQueue);
  const haveStarted = useRef(false);

  useEffect(() => {
    if (haveStarted.current) return;
    haveStarted.current = true;
    const audioTracks = trackRowsToTracks(tracks, { album, artist });
    if (config.autoPlay) {
      void setQueueAndPlay(audioTracks, 0);
    } else {
      setQueue(audioTracks);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AudioPlayer variant={config.variant} size={config.size}>
      <AudioPlayerControlBar variant="stacked">
        <AudioPlayerControlGroup>
          <AudioPlayerTimeDisplay />
          <AudioPlayerSeekBar />
          <AudioPlayerTimeDisplay remaining />
        </AudioPlayerControlGroup>
        <AudioPlayerControlGroup>
          <AudioPlayerControlGroup className="justify-between md:justify-start">
            <AudioPlayerSkipBack />
            <AudioPlayerPlay />
            <AudioPlayerSkipForward />
          </AudioPlayerControlGroup>
          <AudioPlayerVolume />
        </AudioPlayerControlGroup>
      </AudioPlayerControlBar>
    </AudioPlayer>
  );
}
