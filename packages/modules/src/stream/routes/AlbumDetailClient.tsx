'use client';

import {
  AlbumCard,
  AlbumHeader,
  LiveMiniPlayer,
  StreamChromeBar,
  StreamWindow,
  TrackRow,
  useAudioStore,
} from '@modules-fm/ui/audio';
import { ChevronLeft, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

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

function albumToCardData(album: AlbumRow, trackCount?: number, artist?: string) {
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

export function AlbumDetailClient({
  album,
  tracks,
  artist,
  otherAlbums,
  accentTint,
}: {
  album: AlbumRow;
  tracks: ApiTrackRow[];
  artist: string;
  otherAlbums: { album: AlbumRow; trackCount: number }[];
  accentTint: boolean;
}) {
  const router = useRouter();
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

  // Build accent map for the integrated mini-player
  const accentByTrackId = (id: string) => {
    if (tracks.some((t) => t.id === id)) return album.accent;
    return otherAlbums.find((o) => o.album.id === id)?.album.accent;
  };

  return (
    <div data-module="stream" data-page="album-detail">
      <StreamWindow
        accent={album.accent}
        accentTint={accentTint}
        chrome={
          <StreamChromeBar
            left={
              <Link
                href="/music"
                className="h-8 w-8 rounded-md hover:bg-accent/10 flex items-center justify-center text-muted-foreground hover:text-foreground"
                aria-label="Back to music"
              >
                <ChevronLeft className="size-4" />
              </Link>
            }
            center={
              <div className="text-[11px] tracking-[0.16em] uppercase text-foreground/70 font-mono">
                {artist} · Music
              </div>
            }
            right={
              <button
                type="button"
                className="h-8 w-8 rounded-md hover:bg-accent/10 flex items-center justify-center text-muted-foreground hover:text-foreground"
                aria-label="Share"
              >
                <Share2 className="size-4" />
              </button>
            }
          />
        }
        footer={
          <LiveMiniPlayer accentByTrackId={accentByTrackId} />
        }
      >
        {/* Padding + section spacing match reference (px-10 pt-8 pb-8;
            mb-6 between hero and tracks; mt-12 pt-8 before the
            "More by {artist}" rail). */}
        <div className="px-5 pt-6 pb-10 md:px-10 md:pt-8 md:pb-8 flex flex-col">
          <div className="mb-6 flex flex-col gap-4">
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
              size="md"
            />

            {album.externalLinks && Object.keys(album.externalLinks).length > 0 ? (
              <ul className="flex flex-wrap gap-1.5 md:ml-[174px]">
                {Object.entries(album.externalLinks).map(([k, href]) => (
                  <li key={k}>
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="border-border/60 bg-card/30 hover:bg-accent/10 inline-flex items-center rounded-md border px-2.5 py-0.5 text-[11px] capitalize text-foreground/75"
                    >
                      {k}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <section className="-mx-3 flex flex-col">
            {tracks.length === 0 ? (
              <p className="text-muted-foreground text-sm px-3">
                No tracks yet.
              </p>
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

          {otherAlbums.length > 0 ? (
            <section className="mt-12 pt-8 border-t border-border/40 flex flex-col gap-5">
              <div className="flex items-end justify-between">
                <div>
                  <div
                    className="flex items-center gap-1.5 mb-1.5 text-[10.5px] tracking-[0.16em] uppercase font-medium"
                    style={{ color: album.accent }}
                  >
                    <span
                      className="w-3 h-px"
                      style={{ background: album.accent }}
                    />{' '}
                    More from your library
                  </div>
                  <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-foreground">
                    More by {artist}
                  </h2>
                </div>
                <Link
                  href="/music"
                  className="text-[12px] text-muted-foreground hover:text-foreground/80 flex items-center gap-1"
                >
                  See all
                </Link>
              </div>
              <ul className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 md:grid-cols-4 md:gap-x-7 md:gap-y-12 lg:grid-cols-5">
                {otherAlbums.map((o) => (
                  <li key={o.album.id} data-album-slug={o.album.slug}>
                    <AlbumCard
                      variant="tile"
                      album={albumToCardData(o.album, o.trackCount, artist)}
                      onOpen={() => router.push(`/music/albums/${o.album.slug}`)}
                      onPlay={() => router.push(`/music/albums/${o.album.slug}`)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </StreamWindow>

      {/* Hidden control kept for the curl-based smoke check */}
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
    </div>
  );
}
