'use client';

import {
  AlbumCard,
  LiveMiniPlayer,
  StreamChromeBar,
  StreamWindow,
  TrackRow,
  useAudioStore,
} from '@modules-fm/ui/audio';
import { useIsMobile } from '@modules-fm/ui/hooks/use-mobile';
import { Disc3, Search } from 'lucide-react';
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
  accentTint: boolean;
};

function formatDurationSec(seconds: number | null): string {
  if (seconds == null) return '—';
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function albumToCardData(
  album: AlbumRow,
  trackCount?: number,
  artist?: string,
) {
  return {
    id: album.id,
    name: album.title,
    artist: artist ?? '',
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
  accentTint,
}: Props) {
  const router = useRouter();
  const setQueueAndPlay = useAudioStore((s) => s.setQueueAndPlay);
  const currentTrack = useAudioStore((s) => s.currentTrack);
  const isPlaying = useAudioStore((s) => s.isPlaying);
  const isMobile = useIsMobile();

  const playAlbum = (album: AlbumRow, tracks: ApiTrackRow[]) => {
    if (tracks.length === 0) return;
    setQueueAndPlay(trackRowsToTracks(tracks, { album, artist }), 0);
  };

  const accentByTrackId = (id: string) => {
    if (latestTracks.some((t) => t.id === id)) {
      return latest?.accent;
    }
    if (standaloneTracks.some((t) => t.id === id)) {
      return undefined;
    }
    const owningAlbum = albums.find(
      (a) => a.id === latestTracks.find((t) => t.id === id)?.albumId,
    );
    return owningAlbum?.accent;
  };

  const accent = latest?.accent ?? '#22d3a3';

  return (
    <div data-module="stream" data-page="music-index">
      <StreamWindow
        accent={accent}
        accentTint={accentTint}
        chrome={
          <StreamChromeBar
            left={
              <div className="flex items-center gap-2 px-2 text-foreground/85">
                <Disc3 className="size-4" />
                <span className="text-[11px] tracking-[0.16em] uppercase font-mono">
                  Music
                </span>
              </div>
            }
            center={
              <div className="text-[11px] tracking-[0.16em] uppercase text-foreground/55 font-mono">
                {artist}
              </div>
            }
            right={
              <button
                type="button"
                className="h-8 w-8 rounded-md hover:bg-accent/10 flex items-center justify-center text-muted-foreground hover:text-foreground"
                aria-label="Search"
              >
                <Search className="size-4" />
              </button>
            }
          />
        }
        footer={<LiveMiniPlayer accentByTrackId={accentByTrackId} />}
      >
        <div className="px-5 pt-6 pb-10 md:px-10 md:pt-10 md:pb-10 flex flex-col gap-10 md:gap-14">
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
                album={albumToCardData(latest, latestTracks.length, artist)}
                onOpen={() => router.push(`/music/albums/${latest.slug}`)}
                onPlay={() => playAlbum(latest, latestTracks)}
              />
            </section>
          ) : null}

          <section
            data-section="discography-grid"
            className="flex flex-col gap-5"
          >
            <div className="flex items-end justify-between">
              <div>
                <div
                  className="flex items-center gap-1.5 mb-1.5 text-[10.5px] tracking-[0.16em] uppercase font-medium"
                  style={{ color: accent }}
                >
                  <span
                    className="w-3 h-px"
                    style={{ background: accent }}
                  />{' '}
                  Catalog
                </div>
                <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-foreground">
                  Discography
                </h2>
              </div>
              <div className="text-[12px] text-muted-foreground tabular-nums">
                {albums.length} {albums.length === 1 ? 'release' : 'releases'}
              </div>
            </div>
            {albums.length === 0 ? (
              <p className="text-muted-foreground">No releases yet.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 md:grid-cols-4 md:gap-x-7 md:gap-y-12 lg:grid-cols-5">
                {albums.map((a) => (
                  <li key={a.id} data-album-slug={a.slug}>
                    <AlbumCard
                      variant="tile"
                      album={albumToCardData(
                        a,
                        albumTrackCounts[a.id] ?? 0,
                        artist,
                      )}
                      onOpen={() => router.push(`/music/albums/${a.slug}`)}
                      onPlay={() => {
                        if (a.id === latest?.id) {
                          playAlbum(a, latestTracks);
                        } else {
                          router.push(`/music/albums/${a.slug}`);
                        }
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
                      setQueueAndPlay(
                        trackRowsToTracks(standaloneTracks, { artist }),
                        i,
                      );
                      // Mobile: just play. The auto-opened
                      // now-playing sheet IS the single's surface,
                      // so navigating to /music/tracks/[slug] would
                      // strand the user on a hidden detail page once
                      // they dismiss the sheet. Desktop has no sheet,
                      // so the dedicated route is the only place to
                      // see the single's full detail UI.
                      if (!isMobile) {
                        router.push(`/music/tracks/${t.slug}`);
                      }
                    }}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </StreamWindow>
    </div>
  );
}
