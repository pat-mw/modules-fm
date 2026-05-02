'use client';

import Link from 'next/link';

import { useAudioStore } from '@modules-fm/audio-ui';

import { trackRowsToTracks } from '../../client/track-mapper';
import type { AlbumRow, TrackRow } from '../../server/types';
import type { LatestReleaseConfig } from './schema';

/**
 * The CTA cluster on `latest-release` is a client island so it can
 * dispatch into the audio store on click. Layout above is RSC; only
 * this strip is `'use client'`.
 */
export function LatestReleasePlayCta({
  cta,
  album,
  tracks,
  artist,
}: {
  cta: LatestReleaseConfig['cta'];
  album: AlbumRow;
  tracks: TrackRow[];
  artist: string;
}) {
  const setQueueAndPlay = useAudioStore((s) => s.setQueueAndPlay);

  const onPlay = () => {
    if (tracks.length === 0) return;
    void setQueueAndPlay(trackRowsToTracks(tracks, { album, artist }), 0);
  };

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {(cta === 'play' || cta === 'both') && tracks.length > 0 ? (
        <button
          type="button"
          onClick={onPlay}
          className="bg-primary text-primary-foreground inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium hover:opacity-90"
          data-action="play-album"
        >
          Play album
        </button>
      ) : null}
      {(cta === 'open' || cta === 'both') ? (
        <Link
          href={`/music/albums/${album.slug}`}
          className="border-border bg-background text-foreground inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm font-medium hover:bg-accent/30"
        >
          Open album
        </Link>
      ) : null}
    </div>
  );
}
