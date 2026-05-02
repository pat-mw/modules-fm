'use client';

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
import { useEffect, useRef } from 'react';

import { trackRowToTrack } from '../client/track-mapper';
import type { AlbumRow, TrackRow } from '../server/types';

export function TrackDetailClient({
  track,
  album,
  artist,
}: {
  track: TrackRow;
  album: AlbumRow | null;
  artist: string;
}) {
  const setQueue = useAudioStore((s) => s.setQueue);
  const haveLoaded = useRef(false);

  useEffect(() => {
    if (haveLoaded.current) return;
    haveLoaded.current = true;
    setQueue([trackRowToTrack(track, { album, artist })]);
  }, [track, album, artist, setQueue]);

  return (
    <AudioPlayer>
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
