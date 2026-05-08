"use client";

import {
  ChevronDown,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { useMemo } from "react";

import { Button } from "../button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "../drawer";
import { useIsMobile } from "../../hooks/use-mobile";
import { cn } from "../../lib/utils";
import { formatDuration, useAudioStore } from "../../audio";
import { Artwork } from "./artwork";
import { Waveform } from "./waveform";

type NowPlayingSheetProps = {
  /**
   * Optional accent lookup by track id (hex). Drives the waveform
   * playhead glow per album. Same shape `<LiveMiniPlayer>` accepts —
   * supplied by the stream module from its mock data, replaceable by
   * a server-driven map under slice F.
   */
  accentByTrackId?: (trackId: string) => string | undefined;
};

/**
 * Mobile-only full-screen "now playing" sheet. Mounts at the tenant
 * shell (`<StreamShell>`) so it's available on every page where a
 * mini-player bar is rendered — `/`, `/about`, custom builder pages,
 * and the `/music/*` routes.
 *
 * Trigger to open:
 *  - `useAudioStore.setQueueAndPlay` flips `nowPlayingOpen: true`
 *    automatically (see store.ts), so pressing Play on a TrackRow /
 *    AlbumCard / SingleHeader expands the sheet on first dispatch.
 *  - `<LiveMiniPlayer>`'s row-level onClick fires
 *    `setNowPlayingOpen(true)` on mobile, so tapping the bar expands
 *    the sheet later.
 *
 * Trigger to close: chevron-down button in the header + native vaul
 * drag-to-dismiss + Escape. Closed state still shows the bottom mini
 * bar — the sheet is the *expanded* form of the same playback
 * surface, not a replacement for it.
 *
 * Desktop (≥md) is a no-op: `useIsMobile()` gates render, so above
 * 768px the sheet ships zero DOM and zero overlay listeners.
 *
 * Composes against `useAudioStore` directly — no controlled props for
 * playback state. Unlike `<MiniPlayer>` (which has dashboard preview
 * use cases), the sheet is only meaningful as a live surface. Pulling
 * a drag-to-dismiss modal into a non-store context would invite drift
 * between the sheet and the engine.
 */
export function NowPlayingSheet({ accentByTrackId }: NowPlayingSheetProps) {
  const isMobile = useIsMobile();

  const open = useAudioStore((s) => s.nowPlayingOpen);
  const setOpen = useAudioStore((s) => s.setNowPlayingOpen);
  const currentTrack = useAudioStore((s) => s.currentTrack);
  const isPlaying = useAudioStore((s) => s.isPlaying);
  const togglePlay = useAudioStore((s) => s.togglePlay);
  const next = useAudioStore((s) => s.next);
  const previous = useAudioStore((s) => s.previous);
  const seek = useAudioStore((s) => s.seek);
  const currentTime = useAudioStore((s) => s.currentTime);
  const duration = useAudioStore((s) => s.duration);
  const queue = useAudioStore((s) => s.queue);
  const queueIndex = useAudioStore((s) => s.currentQueueIndex);
  const repeatMode = useAudioStore((s) => s.repeatMode);
  const changeRepeatMode = useAudioStore((s) => s.changeRepeatMode);
  const shuffleEnabled = useAudioStore((s) => s.shuffleEnabled);
  const shuffle = useAudioStore((s) => s.shuffle);
  const unshuffle = useAudioStore((s) => s.unshuffle);

  const trackIdStr =
    currentTrack?.id != null ? String(currentTrack.id) : null;
  const seed = useMemo(() => {
    if (!trackIdStr) return 1;
    let h = 0;
    for (let i = 0; i < trackIdStr.length; i++) {
      h = (h * 31 + trackIdStr.charCodeAt(i)) | 0;
    }
    return Math.abs(h) || 1;
  }, [trackIdStr]);

  if (!isMobile) return null;
  if (!currentTrack) return null;

  const accent = trackIdStr ? accentByTrackId?.(trackIdStr) : undefined;
  const remainingSec = Math.max(0, (duration || 0) - (currentTime || 0));
  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const hasPrev = queueIndex > 0;
  const hasNext = queueIndex < queue.length - 1;

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerContent
        // Override vaul's default 80vh cap — this surface is meant to
        // be full-screen on mobile. `100dvh` (dynamic viewport height)
        // accounts for the iOS Safari URL bar so the sheet pins to
        // the actual visible bottom edge.
        //
        // `rounded-none` so the sheet is edge-to-edge; the visual
        // language for "expanded player" on iOS/Android is the whole
        // screen, not a card.
        // shadcn DrawerContent applies variant-prefixed defaults
        // (`data-[vaul-drawer-direction=bottom]:max-h-[80vh]`,
        // `mt-24`, `rounded-t-lg`, `border-t`). tailwind-merge only
        // resolves conflicts within the same variant scope, so the
        // overrides below MUST carry the same `data-[...]` prefix to
        // beat the base — plain `max-h-[100dvh]` would lose to the
        // variant-prefixed cap.
        className={cn(
          "data-[vaul-drawer-direction=bottom]:h-[100dvh]",
          "data-[vaul-drawer-direction=bottom]:max-h-[100dvh]",
          "data-[vaul-drawer-direction=bottom]:mt-0",
          "data-[vaul-drawer-direction=bottom]:rounded-none",
          "data-[vaul-drawer-direction=bottom]:border-0",
          "bg-background",
        )}
        // a11y description; visible label is the album eyebrow below.
      >
        {/* DrawerTitle is required by vaul for a11y but visually we
            use the album eyebrow as the title affordance. */}
        <DrawerTitle className="sr-only">
          Now playing: {currentTrack.title ?? "—"}
        </DrawerTitle>
        <DrawerDescription className="sr-only">
          {currentTrack.artist ?? ""} —{" "}
          {currentTrack.album ?? "Track"}
        </DrawerDescription>

        <div
          className="relative flex h-full flex-col px-5 pt-3"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          {/* Header — chevron-down + album eyebrow */}
          <div className="grid grid-cols-[40px_1fr_40px] items-center pb-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setOpen(false)}
              aria-label="Close now playing"
              className="size-10 rounded-full text-muted-foreground hover:text-foreground"
            >
              <ChevronDown className="size-5" />
            </Button>
            <div className="flex flex-col items-center justify-center text-center">
              <span className="text-[10.5px] tracking-[0.16em] uppercase font-medium text-muted-foreground">
                Now playing
              </span>
              {currentTrack.album ? (
                <span className="text-[12px] text-foreground/85 truncate max-w-[200px]">
                  {currentTrack.album}
                </span>
              ) : null}
            </div>
            {/* Reserved slot — queue / stack button when that UI lands. */}
            <span aria-hidden className="size-10" />
          </div>

          {/* Hero artwork — capped so the transport row stays above
              the safe-area on small phones. Square aspect, centered. */}
          <div className="flex flex-1 items-center justify-center py-4">
            <div className="w-full max-w-[min(80vw,360px)]">
              <Artwork
                src={currentTrack.artwork ?? null}
                label={(currentTrack.album ?? "TRACK").toUpperCase()}
                accent={accent ?? "#888"}
                radius={18}
              />
            </div>
          </div>

          {/* Title + artist */}
          <div className="mb-4">
            <div className="text-xl font-semibold leading-tight tracking-[-0.01em] text-foreground truncate">
              {currentTrack.title ?? "—"}
            </div>
            <div className="text-sm text-muted-foreground truncate">
              {currentTrack.artist ?? ""}
            </div>
          </div>

          {/* Waveform — tap-anywhere to seek */}
          <Waveform
            progress={progress}
            barCount={90}
            accent={accent}
            height={56}
            seed={seed}
            peaks={currentTrack.peaks}
            onSeek={(f) => seek(f * duration)}
          />

          {/* Time row */}
          <div className="mt-2 mb-6 flex items-center justify-between">
            <span className="text-xs tabular-nums text-muted-foreground">
              {formatDuration(currentTime || 0)}
            </span>
            <span className="text-xs tabular-nums text-muted-foreground">
              -{formatDuration(remainingSec)}
            </span>
          </div>

          {/* Transport — shuffle / prev / play / next / repeat */}
          <div className="mb-6 flex items-center justify-between">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => (shuffleEnabled ? unshuffle() : shuffle())}
              aria-label={shuffleEnabled ? "Disable shuffle" : "Enable shuffle"}
              aria-pressed={shuffleEnabled}
              className={cn(
                "size-11 rounded-full",
                shuffleEnabled
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Shuffle className="size-5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={previous}
              disabled={!hasPrev}
              aria-label="Previous"
              className="size-12 rounded-full text-foreground hover:bg-accent disabled:text-muted-foreground/40"
            >
              <SkipBack className="size-7" />
            </Button>
            <Button
              type="button"
              size="icon"
              onClick={togglePlay}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="size-16 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 shadow-[0_10px_30px_rgba(0,0,0,0.35)]"
            >
              {isPlaying ? (
                <Pause className="size-6" />
              ) : (
                <Play className="size-6" />
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={next}
              disabled={!hasNext}
              aria-label="Next"
              className="size-12 rounded-full text-foreground hover:bg-accent disabled:text-muted-foreground/40"
            >
              <SkipForward className="size-7" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={changeRepeatMode}
              aria-label={`Repeat: ${repeatMode}`}
              aria-pressed={repeatMode !== "none"}
              className={cn(
                "size-11 rounded-full",
                repeatMode !== "none"
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Repeat className="size-5" />
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
