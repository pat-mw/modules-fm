'use client';

import { useAudioStore } from '@modules-fm/audio-ui';

import { trackRowsToTracks } from '../../client/track-mapper';
import type { AlbumRow, TrackRow } from '../../server/types';

export function FeaturedAlbumPlay({
  album,
  tracks,
  artist,
  tone = 'light',
}: {
  album: AlbumRow;
  tracks: TrackRow[];
  artist: string;
  tone?: 'light' | 'dark';
}) {
  const setQueueAndPlay = useAudioStore((s) => s.setQueueAndPlay);
  if (tracks.length === 0) return null;

  const onPlay = () =>
    void setQueueAndPlay(trackRowsToTracks(tracks, { album, artist }), 0);

  return (
    <button
      type="button"
      onClick={onPlay}
      data-action="play-featured"
      className={
        tone === 'dark'
          ? 'mt-2 inline-flex w-fit items-center gap-2 rounded-md bg-white px-4 py-2 text-sm font-medium text-black hover:opacity-90'
          : 'mt-2 inline-flex w-fit items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90'
      }
    >
      Play album
    </button>
  );
}
