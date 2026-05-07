'use client';

import { useAudioStore } from '@modules-fm/ui/audio';

/**
 * trackId → per-album accent lookup. Slice F: accent is now carried
 * on every `Track` dispatched into the engine (via
 * `track-mapper.ts`'s `accent` propagation), so the lookup just
 * reads the engine state.
 *
 * Used by `<PersistentMiniPlayer>` and `<PersistentNowPlayingSheet>`
 * — both can resolve waveform glow / EQ indicator colour without
 * coupling to the data layer or tenant-specific seed.
 *
 * Returns `undefined` when the track id isn't in the current queue
 * (the floating player only ever asks about the currently-loaded
 * track, so this is fine; the engine guarantees `currentTrack.id`
 * is in the queue when `currentTrack !== null`).
 */
export function trackIdToAccent(trackId: string): string | undefined {
  const queue = useAudioStore.getState().queue;
  for (const t of queue) {
    if (String(t.id ?? '') === trackId) {
      const accent = (t as { accent?: unknown }).accent;
      return typeof accent === 'string' ? accent : undefined;
    }
  }
  return undefined;
}
