/**
 * Media Session API bridge — surfaces the active track to the OS so
 * Android notification panel, iOS Control Center / lock screen, and
 * Bluetooth headphone media keys all show metadata + working
 * play/pause/next/previous controls instead of the generic
 * "Audio playing in this tab" widget.
 *
 * All exports are SSR-safe and feature-detect `'mediaSession' in
 * navigator`. Browsers without the API silently no-op.
 *
 * The provider (`use-audio-provider.ts`) is the only caller — it
 * subscribes to the audio store and pipes changes through these
 * helpers. Action handler dispatchers are passed in so this module
 * stays decoupled from the store.
 */

import type { Track } from "./html-audio";

type PlaybackState = "playing" | "paused" | "none";

export type MediaSessionDispatchers = {
  play: () => void;
  pause: () => void;
  next: () => void;
  previous: () => void;
  seek: (time: number) => void;
};

export type MediaSessionRegisterOptions = {
  /** Whether the queue currently has a next track to advance to. */
  hasNext: boolean;
  /** Whether the queue currently has a previous track to step back to. */
  hasPrevious: boolean;
};

function isAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    "mediaSession" in navigator
  );
}

/**
 * Build the OS metadata payload from a `Track`. Three artwork sizes
 * point at the same URL — we don't yet serve multi-size variants
 * from Storage; the OS picks whichever entry it likes and scales.
 * Pass `null` to clear the OS widget (queue empty / tab closing).
 */
export function syncMediaSessionMetadata(track: Track | null): void {
  if (!isAvailable()) {
    return;
  }
  if (!track) {
    navigator.mediaSession.metadata = null;
    return;
  }
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title ?? "",
    artist: track.artist ?? "",
    album: track.album ?? "",
    artwork: track.artwork
      ? [
          { src: track.artwork, sizes: "96x96", type: "image/jpeg" },
          { src: track.artwork, sizes: "256x256", type: "image/jpeg" },
          { src: track.artwork, sizes: "512x512", type: "image/jpeg" },
        ]
      : [],
  });
}

export function syncMediaSessionPlaybackState(state: PlaybackState): void {
  if (!isAvailable()) {
    return;
  }
  navigator.mediaSession.playbackState = state;
}

/**
 * Powers the lock-screen scrubber. Skipped for live streams
 * (`duration` not finite) — Media Session rejects those with a
 * TypeError. Call at most ~once per second; the OS doesn't repaint
 * faster than that.
 */
export function syncMediaSessionPositionState(params: {
  currentTime: number;
  duration: number;
  playbackRate: number;
}): void {
  if (!isAvailable()) {
    return;
  }
  const { currentTime, duration, playbackRate } = params;
  if (
    !Number.isFinite(duration) ||
    duration <= 0 ||
    !Number.isFinite(currentTime)
  ) {
    return;
  }
  try {
    navigator.mediaSession.setPositionState({
      duration,
      position: Math.max(0, Math.min(currentTime, duration)),
      playbackRate: playbackRate > 0 ? playbackRate : 1,
    });
  } catch {
    // Browsers are strict about position-state validity; if rejected
    // (e.g. position > duration mid-seek) just skip this tick.
  }
}

/**
 * (Re-)register OS action handlers. `previoustrack` / `nexttrack` are
 * passed `null` when the queue has no prev / next so the OS shows
 * them disabled instead of firing a no-op handler.
 */
export function registerActionHandlers(
  dispatchers: MediaSessionDispatchers,
  options: MediaSessionRegisterOptions,
): void {
  if (!isAvailable()) {
    return;
  }
  const ms = navigator.mediaSession;

  ms.setActionHandler("play", () => dispatchers.play());
  ms.setActionHandler("pause", () => dispatchers.pause());
  ms.setActionHandler(
    "previoustrack",
    options.hasPrevious ? () => dispatchers.previous() : null,
  );
  ms.setActionHandler(
    "nexttrack",
    options.hasNext ? () => dispatchers.next() : null,
  );

  // `seekto` is the only action whose handler receives details. Older
  // browsers (esp. older Safari) throw on unknown actions — guard.
  try {
    ms.setActionHandler("seekto", (event) => {
      if (typeof event.seekTime === "number") {
        dispatchers.seek(event.seekTime);
      }
    });
  } catch {
    // seekto unsupported — fall back to play/pause-only controls.
  }
}

/**
 * Tear-down: clear handlers, metadata, and playback state. Called on
 * provider unmount so the OS widget disappears when the audio tree
 * leaves the page (or the tab closes).
 */
export function clearActionHandlers(): void {
  if (!isAvailable()) {
    return;
  }
  const ms = navigator.mediaSession;
  const actions: MediaSessionAction[] = [
    "play",
    "pause",
    "previoustrack",
    "nexttrack",
    "seekto",
    "seekforward",
    "seekbackward",
    "stop",
  ];
  for (const action of actions) {
    try {
      ms.setActionHandler(action, null);
    } catch {
      // Action unsupported in this browser — nothing to clear.
    }
  }
  ms.metadata = null;
  ms.playbackState = "none";
}
