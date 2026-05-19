'use client';

import {
  LiveMiniPlayer,
  SingleHeader,
  type SingleHeaderMode,
  StreamChromeBar,
  StreamWindow,
  Waveform,
  formatDuration,
  useAudioStore,
} from '@modules-fm/ui/audio';
import { ChevronLeft, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { trackRowToTrack } from '../client/track-mapper';
import type { AlbumRow, TrackRow } from '../server/types';

function deriveDuration(t: TrackRow): string | undefined {
  return t.durationSec != null ? formatDuration(t.durationSec) : undefined;
}

function trackSeed(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h) || 1;
}

export function TrackDetailClient({
  track,
  album,
  artist,
  accentTint,
}: {
  track: TrackRow;
  album: AlbumRow | null;
  artist: string;
  accentTint: boolean;
}) {
  const setQueue = useAudioStore((s) => s.setQueue);
  const setQueueAndPlay = useAudioStore((s) => s.setQueueAndPlay);
  const togglePlay = useAudioStore((s) => s.togglePlay);
  const isPlaying = useAudioStore((s) => s.isPlaying);
  const currentTrack = useAudioStore((s) => s.currentTrack);
  const currentTime = useAudioStore((s) => s.currentTime);
  const duration = useAudioStore((s) => s.duration);
  const seek = useAudioStore((s) => s.seek);
  const haveLoaded = useRef(false);
  const [videoMode, setVideoMode] = useState<SingleHeaderMode>('cover');

  useEffect(() => {
    if (haveLoaded.current) return;
    haveLoaded.current = true;
    setQueue([trackRowToTrack(track, { album, artist })]);
  }, [track, album, artist, setQueue]);

  const isCurrent = currentTrack?.id === track.id;
  const audioPlaying = isCurrent && isPlaying;
  const accent = album?.accent ?? '#22d3a3';

  const handleToggleAudio = () => {
    if (isCurrent) {
      togglePlay();
    } else {
      setQueueAndPlay([trackRowToTrack(track, { album, artist })], 0);
    }
  };

  const seekFraction = (f: number) => {
    if (!duration) return;
    seek(f * duration);
  };

  const accentByTrackId = (id: string) =>
    String(id) === String(track.id) ? accent : undefined;

  return (
    <div data-module="stream" data-page="track-detail">
      <StreamWindow
        accent={accent}
        accentTint={accentTint}
        chrome={
          <StreamChromeBar
            left={
              album ? (
                <Link
                  href={`/music/albums/${album.slug}`}
                  className="h-8 w-8 rounded-md hover:bg-accent/10 flex items-center justify-center text-muted-foreground hover:text-foreground"
                  aria-label="Back to album"
                >
                  <ChevronLeft className="size-4" />
                </Link>
              ) : (
                <Link
                  href="/music"
                  className="h-8 w-8 rounded-md hover:bg-accent/10 flex items-center justify-center text-muted-foreground hover:text-foreground"
                  aria-label="Back to music"
                >
                  <ChevronLeft className="size-4" />
                </Link>
              )
            }
            center={
              <div className="text-[11px] tracking-[0.16em] uppercase text-foreground/70 font-mono">
                {artist} · Single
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
        footer={<LiveMiniPlayer accentByTrackId={accentByTrackId} />}
      >
        <div className="px-5 pt-6 pb-10 md:px-10 md:pt-8 md:pb-8 flex flex-col gap-8">
          <SingleHeader
            single={{
              name: track.title,
              artist,
              cover: track.coverUrl,
              label: track.title.toUpperCase(),
              releaseDate: album?.releaseDate ?? undefined,
              duration: deriveDuration(track),
              videoUrl: null,
              videoPoster: null,
            }}
            accent={accent}
            description={album?.description}
            mode={videoMode}
            audioPlaying={audioPlaying}
            onToggleAudio={handleToggleAudio}
          />

          {/* Waveform card matching the reference: bordered rounded-2xl
              container with eyebrow label + meta on top, the bar grid
              centered in the middle, and time markers along the bottom. */}
          <section className="rounded-2xl border border-border/60 bg-card/20 px-5 py-5 md:px-7 md:py-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div
                className="flex items-center gap-2 text-[11px] tracking-[0.16em] uppercase font-mono text-foreground/75"
                style={{ color: accent }}
              >
                <span
                  className="size-1.5 rounded-full"
                  style={{ background: accent }}
                />
                <span>Master</span>
                <span className="text-foreground/30">·</span>
                <span className="text-foreground/55">Live</span>
              </div>
              <div className="text-[11px] tracking-[0.14em] uppercase font-mono text-foreground/55 flex items-center gap-2">
                <span>{deriveDuration(track) ?? '—'}</span>
              </div>
            </div>
            <Waveform
              progress={
                isCurrent && duration > 0
                  ? Math.min(1, currentTime / duration)
                  : 0
              }
              accent={accent}
              height={96}
              barCount={180}
              seed={trackSeed(String(track.id))}
              peaks={track.peaks ?? undefined}
              onSeek={isCurrent ? seekFraction : undefined}
            />
            <div className="flex items-center justify-between text-[11.5px] tabular-nums text-muted-foreground/85 font-mono">
              <span>{isCurrent ? formatDuration(currentTime) : '0:00'}</span>
              <span>{deriveDuration(track) ?? '—'}</span>
            </div>
          </section>

          {album ? (
            <Link
              href={`/music/albums/${album.slug}`}
              className="text-muted-foreground text-[12.5px] hover:text-foreground/85 w-fit"
            >
              ← Back to {album.title}
            </Link>
          ) : null}
        </div>
      </StreamWindow>

      {/* Hidden controls kept for existing curl-based smoke checks */}
      <button
        type="button"
        className="sr-only"
        data-action="play-track"
        onClick={handleToggleAudio}
        aria-hidden="true"
        tabIndex={-1}
      >
        Play track
      </button>
      <button
        type="button"
        className="sr-only"
        onClick={() =>
          setVideoMode((m) => (m === 'cover' ? 'video-inline' : 'cover'))
        }
        aria-hidden="true"
        tabIndex={-1}
      >
        toggle video mode
      </button>
    </div>
  );
}
