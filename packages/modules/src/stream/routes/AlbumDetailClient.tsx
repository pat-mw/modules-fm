'use client';

import { AudioTrackList, useAudioStore } from '@modules-fm/audio-ui';

import { trackRowsToTracks } from '../client/track-mapper';
import type { AlbumRow, TrackRow } from '../server/types';

export function AlbumDetailClient({
  album,
  tracks,
  artist,
}: {
  album: AlbumRow;
  tracks: TrackRow[];
  artist: string;
}) {
  const setQueueAndPlay = useAudioStore((s) => s.setQueueAndPlay);
  const audioTracks = trackRowsToTracks(tracks, { album, artist });

  if (tracks.length === 0) {
    return <p className="text-muted-foreground text-sm">No tracks yet.</p>;
  }

  return (
    <section className="flex flex-col gap-3">
      <button
        type="button"
        onClick={() => void setQueueAndPlay(audioTracks, 0)}
        className="bg-primary text-primary-foreground inline-flex w-fit items-center gap-2 rounded-md px-4 py-2 text-sm font-medium hover:opacity-90"
        data-action="play-album"
      >
        Play album
      </button>
      <AudioTrackList
        tracks={audioTracks}
        mode="static"
        media="index"
        actions="play-pause"
        onTrackSelect={(index) => {
          void setQueueAndPlay(audioTracks, index);
        }}
      />
    </section>
  );
}
