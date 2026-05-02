'use client';

import { AlbumHeader, TrackRow, useAudioStore } from '@modules-fm/audio-ui';

import { trackRowsToTracks } from '../client/track-mapper';
import type { AlbumRow, TrackRow as ApiTrackRow } from '../server/types';

function formatDurationSec(seconds: number | null): string {
  if (seconds == null) return '—';
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function totalDurationLabel(tracks: ApiTrackRow[]): string {
  const sec = tracks.reduce((acc, t) => acc + (t.durationSec ?? 0), 0);
  if (!sec) return '';
  const m = Math.floor(sec / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}h ${m % 60}m`;
  return `${m} min`;
}

export function AlbumDetailClient({
  album,
  tracks,
  artist,
}: {
  album: AlbumRow;
  tracks: ApiTrackRow[];
  artist: string;
}) {
  const setQueueAndPlay = useAudioStore((s) => s.setQueueAndPlay);
  const currentTrack = useAudioStore((s) => s.currentTrack);
  const isPlaying = useAudioStore((s) => s.isPlaying);
  const togglePlay = useAudioStore((s) => s.togglePlay);

  const audioTracks = trackRowsToTracks(tracks, { album, artist });
  const albumIsCurrent =
    currentTrack && tracks.some((t) => t.id === currentTrack.id);
  const albumPlaying = !!albumIsCurrent && isPlaying;

  const handleTogglePlay = () => {
    if (tracks.length === 0) return;
    if (albumIsCurrent) {
      togglePlay();
    } else {
      setQueueAndPlay(audioTracks, 0);
    }
  };

  return (
    <article
      data-module="stream"
      data-page="album-detail"
      className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-12"
    >
      <AlbumHeader
        album={album.title}
        artist={artist}
        cover={album.coverUrl}
        accent={album.accent}
        label={album.title.toUpperCase()}
        trackCount={tracks.length}
        totalDuration={totalDurationLabel(tracks)}
        playing={albumPlaying}
        onTogglePlay={handleTogglePlay}
        onShuffle={tracks.length > 1 ? handleTogglePlay : undefined}
        description={album.description}
        size="lg"
      />

      {album.externalLinks && Object.keys(album.externalLinks).length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {Object.entries(album.externalLinks).map(([k, href]) => (
            <li key={k}>
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                className="border-border bg-card hover:bg-accent/10 inline-flex items-center rounded-md border px-3 py-1 text-xs capitalize text-foreground/80"
              >
                {k}
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      <section className="-mx-3 flex flex-col">
        {tracks.length === 0 ? (
          <p className="text-muted-foreground text-sm px-3">No tracks yet.</p>
        ) : (
          tracks.map((t, i) => (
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
                  setQueueAndPlay(audioTracks, i);
                }
              }}
            />
          ))
        )}
      </section>

      <button
        type="button"
        onClick={handleTogglePlay}
        className="sr-only"
        data-action="play-album"
        aria-hidden="true"
        tabIndex={-1}
      >
        Play album
      </button>
    </article>
  );
}
