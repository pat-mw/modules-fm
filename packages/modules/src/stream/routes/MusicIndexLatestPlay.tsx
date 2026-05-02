'use client';

import Link from 'next/link';

import { useAudioStore } from '@modules-fm/audio-ui';

import { trackRowsToTracks } from '../client/track-mapper';
import type { AlbumRow, TrackRow } from '../server/types';

export function MusicIndexLatestPlay({
  album,
  tracks,
  artist,
}: {
  album: AlbumRow;
  tracks: TrackRow[];
  artist: string;
}) {
  const setQueueAndPlay = useAudioStore((s) => s.setQueueAndPlay);

  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {tracks.length > 0 ? (
        <button
          type="button"
          onClick={() =>
            void setQueueAndPlay(
              trackRowsToTracks(tracks, { album, artist }),
              0,
            )
          }
          className="bg-primary text-primary-foreground inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium hover:opacity-90"
        >
          Play album
        </button>
      ) : null}
      <Link
        href={`/music/albums/${album.slug}`}
        className="border-border bg-background hover:bg-accent/30 inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm font-medium"
      >
        Open album
      </Link>
    </div>
  );
}
