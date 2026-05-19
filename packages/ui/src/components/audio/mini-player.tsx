"use client";

import { Pause, Play, Repeat, SkipBack, SkipForward } from "lucide-react";
import { type MouseEvent, useMemo } from "react";
import { cn } from "../../lib/utils";
import { formatDuration, useAudioStore } from "../../audio";
import { useIsMobile } from "../../hooks/use-mobile";
import { Artwork } from "./artwork";
import { Waveform } from "./waveform";

type MiniPlayerProps = {
  /** Cover image URL. */
  cover?: string | null;
  /** Eyebrow above title. Defaults to album name. */
  album?: string;
  /** Track title. */
  trackTitle?: string;
  /** Per-album accent (hex). */
  accent?: string;
  /** Engine playing state. */
  playing: boolean;
  onTogglePlay: () => void;
  onNext?: () => void;
  onPrevious?: () => void;
  /** 0..1 played fraction. */
  progress: number;
  onSeek?: (fraction: number) => void;
  /** Formatted current/remaining time strings. */
  currentTime?: string;
  remaining?: string;
  /** Hash for waveform deterministic bars (track id-derived). LCG fallback only. */
  seed?: number;
  /**
   * Real waveform peaks (140 floats in `[0..1]`) extracted at upload.
   * When present, supersedes `seed` and renders a true silhouette;
   * otherwise the LCG bars run via `seed`.
   */
  peaks?: number[];
  className?: string;
  /**
   * Optional click handler attached to the bar root. Used by
   * `<LiveMiniPlayer>` on mobile to expand the now-playing sheet.
   * Inner buttons stop propagation so they don't double-fire.
   */
  onBarClick?: () => void;
};

/** Stops propagation so an inner control click doesn't bubble up to
 *  the bar's `onBarClick` (which would expand the sheet). Wraps the
 *  caller's handler. */
function stop<E extends MouseEvent>(handler: (() => void) | undefined) {
  if (!handler) return undefined;
  return (e: E) => {
    e.stopPropagation();
    handler();
  };
}

/**
 * Compact strip: artwork + meta + Rev/Play/Ffd + Repeat + Waveform.
 * Pure controlled — wire from `useAudioStore` at the call site for live
 * use, or use <LiveMiniPlayer /> below for the ergonomic default.
 */
export function MiniPlayer({
  cover,
  album,
  trackTitle,
  accent = "#22d3a3",
  playing,
  onTogglePlay,
  onNext,
  onPrevious,
  progress,
  onSeek,
  currentTime,
  remaining,
  seed = 1,
  peaks,
  className,
  onBarClick,
}: MiniPlayerProps) {
  return (
    <div
      className={cn(
        "relative ms-chrome bg-card/85 border-t",
        onBarClick && "cursor-pointer select-none",
        className,
      )}
      onClick={onBarClick}
      role={onBarClick ? "button" : undefined}
      tabIndex={onBarClick ? 0 : undefined}
      onKeyDown={
        onBarClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onBarClick();
              }
            }
          : undefined
      }
      aria-label={onBarClick ? "Open now playing" : undefined}
    >
      <div className="flex items-center gap-3 md:gap-4 px-3 md:px-4 h-[66px]">
        <div className="flex items-center gap-3 flex-1 min-w-0 md:flex-none md:min-w-[180px] md:max-w-[260px]">
          <Artwork
            src={cover}
            label={album?.toUpperCase() ?? "TRACK"}
            accent={accent}
            size={44}
            radius={8}
            shadow={false}
          />
          <div className="min-w-0 flex-1">
            {album ? (
              <div className="text-[9.5px] tracking-[0.14em] uppercase text-muted-foreground/85 truncate">
                {album}
              </div>
            ) : null}
            <div className="text-[12.5px] text-foreground/90 truncate">
              {trackTitle ?? "—"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-foreground/85">
          <button
            type="button"
            onClick={stop(onPrevious)}
            disabled={!onPrevious}
            className="hidden md:flex h-8 w-8 items-center justify-center hover:text-foreground disabled:text-muted-foreground/40 disabled:hover:text-muted-foreground/40"
            aria-label="Previous"
          >
            <SkipBack className="size-4" />
          </button>
          <button
            type="button"
            onClick={stop(onTogglePlay)}
            className="h-9 w-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center hover:scale-105 transition-transform"
            aria-label={playing ? "Pause" : "Play"}
          >
            {playing ? <Pause className="size-3.5" /> : <Play className="size-3" />}
          </button>
          <button
            type="button"
            onClick={stop(onNext)}
            disabled={!onNext}
            className="hidden md:flex h-8 w-8 items-center justify-center hover:text-foreground disabled:text-muted-foreground/40 disabled:hover:text-muted-foreground/40"
            aria-label="Next"
          >
            <SkipForward className="size-4" />
          </button>
          <button
            type="button"
            onClick={(e) => e.stopPropagation()}
            className="hidden md:flex h-8 w-8 items-center justify-center text-muted-foreground hover:text-foreground"
            aria-label="Repeat"
          >
            <Repeat className="size-3.5" />
          </button>
        </div>
        <div
          className="hidden md:flex flex-1 items-center gap-3 min-w-0"
          onClick={(e) => e.stopPropagation()}
        >
          {currentTime ? (
            <span className="text-[11px] text-muted-foreground/85 tabular-nums">
              {currentTime}
            </span>
          ) : null}
          <div className="flex-1 min-w-0">
            <Waveform
              progress={progress}
              barCount={160}
              accent={accent}
              height={32}
              seed={seed}
              peaks={peaks}
              onSeek={onSeek}
            />
          </div>
          {remaining ? (
            <span className="text-[11px] text-muted-foreground/85 tabular-nums">
              {remaining}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * Auto-subscribed wrapper: reads track + transport state from
 * `useAudioStore` and renders nothing when there's no current track.
 *
 * @param accentByTrackId — optional map from track.id → accent hex. Lets
 *   the route layer plumb per-album accents without coupling the store.
 */
export function LiveMiniPlayer({
  accentByTrackId,
  className,
}: {
  accentByTrackId?: (trackId: string) => string | undefined;
  className?: string;
}) {
  const currentTrack = useAudioStore((s) => s.currentTrack);
  const isPlaying = useAudioStore((s) => s.isPlaying);
  const progress = useAudioStore((s) => s.progress);
  const currentTime = useAudioStore((s) => s.currentTime);
  const duration = useAudioStore((s) => s.duration);
  const togglePlay = useAudioStore((s) => s.togglePlay);
  const next = useAudioStore((s) => s.next);
  const previous = useAudioStore((s) => s.previous);
  const seek = useAudioStore((s) => s.seek);
  const queue = useAudioStore((s) => s.queue);
  const queueIndex = useAudioStore((s) => s.currentQueueIndex);
  const setNowPlayingOpen = useAudioStore((s) => s.setNowPlayingOpen);
  const isMobile = useIsMobile();

  const trackIdStr = currentTrack?.id != null ? String(currentTrack.id) : null;
  const seed = useMemo(() => {
    if (!trackIdStr) return 1;
    let h = 0;
    for (let i = 0; i < trackIdStr.length; i++) {
      h = (h * 31 + trackIdStr.charCodeAt(i)) | 0;
    }
    return Math.abs(h) || 1;
  }, [trackIdStr]);

  if (!currentTrack) return null;

  const remainingSec = Math.max(0, (duration || 0) - (currentTime || 0));
  const accent = trackIdStr ? accentByTrackId?.(trackIdStr) : undefined;

  return (
    <MiniPlayer
      cover={currentTrack.artwork ?? undefined}
      album={currentTrack.album ?? undefined}
      trackTitle={currentTrack.title ?? undefined}
      accent={accent}
      playing={isPlaying}
      onTogglePlay={togglePlay}
      onNext={queueIndex < queue.length - 1 ? next : undefined}
      onPrevious={queueIndex > 0 ? previous : undefined}
      progress={duration > 0 ? Math.min(1, currentTime / duration) : 0}
      onSeek={(f) => seek(f * duration)}
      currentTime={formatDuration(currentTime || 0)}
      remaining={`-${formatDuration(remainingSec)}`}
      seed={seed}
      peaks={currentTrack.peaks}
      className={className}
      onBarClick={isMobile ? () => setNowPlayingOpen(true) : undefined}
    />
  );
}
