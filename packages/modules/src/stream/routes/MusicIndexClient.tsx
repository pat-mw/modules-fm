'use client';

import { AlbumCard, TrackRow, useAudioStore } from '@modules-fm/audio-ui';
import { useRouter } from 'next/navigation';

import { trackRowsToTracks } from '../client/track-mapper';
import type { AlbumRow, TrackRow as ApiTrackRow } from '../server/types';

type Props = {
  artist: string;
  latest: AlbumRow | null;
  latestTracks: ApiTrackRow[];
  albums: AlbumRow[];
  albumTrackCounts: Record<string, number>;
  standaloneTracks: ApiTrackRow[];
};

function formatDurationSec(seconds: number | null): string {
  if (seconds == null) return '—';
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function albumToCardData(album: AlbumRow, trackCount?: number) {
  return {
    id: album.id,
    name: album.title,
    artist: '',
    cover: album.coverUrl,
    accent: album.accent,
    trackCount,
    lastUpdated: album.releaseDate.slice(0, 7),
    label: album.title.toUpperCase(),
  };
}

export function MusicIndexClient({
  artist,
  latest,
  latestTracks,
  albums,
  albumTrackCounts,
  standaloneTracks,
}: Props) {
  const router = useRouter();
  const setQueueAndPlay = useAudioStore((s) => s.setQueueAndPlay);
  const setQueue = useAudioStore((s) => s.setQueue);
  const currentTrack = useAudioStore((s) => s.currentTrack);
  const isPlaying = useAudioStore((s) => s.isPlaying);

  const playAlbum = (album: AlbumRow, tracks: ApiTrackRow[]) => {
    if (tracks.length === 0) return;
    setQueueAndPlay(trackRowsToTracks(tracks, { album, artist }), 0);
  };

  const playStandalone = (track: ApiTrackRow, index: number) => {
    setQueueAndPlay(
      trackRowsToTracks(standaloneTracks, { artist }),
      index,
    );
  };

  const openTrack = (slug: string) => {
    router.push(`/music/tracks/${slug}`);
  };

  const openAlbum = (slug: string) => {
    router.push(`/music/albums/${slug}`);
  };

  return (
    <div
      className="mx-auto flex max-w-6xl flex-col gap-12 px-6 py-12"
      data-page="music-index"
    >
      <header>
        <div className="text-[10.5px] tracking-[0.16em] uppercase text-muted-foreground/85 mb-2">
          {artist}
        </div>
        <h1 className="text-[44px] font-semibold tracking-[-0.02em] leading-tight text-foreground">
          Music
        </h1>
        <p className="text-muted-foreground mt-1 text-[14px]">
          Albums, singles, and music-video releases.
        </p>
      </header>

      {latest ? (
        <section data-section="latest-release">
          <AlbumCard
            variant="feature"
            album={{
              ...albumToCardData(latest, latestTracks.length),
              artist,
            }}
            onOpen={() => openAlbum(latest.slug)}
            onPlay={() => playAlbum(latest, latestTracks)}
          />
        </section>
      ) : null}

      <section
        data-section="discography-grid"
        className="flex flex-col gap-5"
      >
        <div className="flex items-end justify-between">
          <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-foreground">
            Discography
          </h2>
          <div className="text-[12px] text-muted-foreground">
            {albums.length} {albums.length === 1 ? 'release' : 'releases'}
          </div>
        </div>
        {albums.length === 0 ? (
          <p className="text-muted-foreground">No releases yet.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {albums.map((a) => (
              <li key={a.id} data-album-slug={a.slug}>
                <AlbumCard
                  variant="tile"
                  album={{
                    ...albumToCardData(a, albumTrackCounts[a.id] ?? 0),
                    artist,
                  }}
                  onOpen={() => openAlbum(a.slug)}
                  onPlay={() => {
                    // Re-derive tracks for this album when the FAB is pressed
                    // so we don't bloat the SSR payload with every album's
                    // track list — the user can navigate to the album page
                    // for the full list, but Play just dispatches the queue.
                    const wasLatest = a.id === latest?.id;
                    if (wasLatest) {
                      playAlbum(a, latestTracks);
                      return;
                    }
                    // For non-latest, we don't have tracks loaded; route to
                    // the album page where Play will work via AlbumDetailClient.
                    openAlbum(a.slug);
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {standaloneTracks.length > 0 ? (
        <section
          data-section="standalone-tracks"
          className="flex flex-col gap-3"
        >
          <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-foreground">
            Singles
          </h2>
          <div className="-mx-3 flex flex-col">
            {standaloneTracks.map((t, i) => (
              <TrackRow
                key={t.id}
                idx={i + 1}
                title={t.title}
                duration={formatDurationSec(t.durationSec)}
                active={currentTrack?.id === t.id}
                playing={isPlaying && currentTrack?.id === t.id}
                onClick={() => {
                  setQueue(trackRowsToTracks(standaloneTracks, { artist }), i);
                  playStandalone(t, i);
                  openTrack(t.slug);
                }}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
