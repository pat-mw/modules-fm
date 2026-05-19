'use client';

import { useEffect, useMemo, useRef } from 'react';

import { LiveMiniPlayer, useAudioStore } from '@modules-fm/ui/audio';

import { trackRowsToTracks } from '../../client/track-mapper';
import type { AlbumRow, TrackRow } from '../../server/types';
import type { MiniPlayerBlockConfig } from './schema';

/**
 * Inline player block. Distinct from the global persistent mini-player
 * (mounted in the tenant layout's `<StreamShell>`) — this one is
 * embedded inside the page and starts the configured source on mount.
 *
 * Composes against the parent `<AudioProvider>` so playback state stays
 * in sync with the persistent mini-player.
 */
export function MiniPlayerBlockClient({
  config,
  tracks,
  album,
  artist,
}: {
  config: MiniPlayerBlockConfig;
  tracks: TrackRow[];
  album: AlbumRow | null;
  artist: string;
}) {
  const setQueueAndPlay = useAudioStore((s) => s.setQueueAndPlay);
  const setQueue = useAudioStore((s) => s.setQueue);
  const haveStarted = useRef(false);

  useEffect(() => {
    if (haveStarted.current) return;
    haveStarted.current = true;

    // If the global store already has a track loaded — from a prior
    // page in this session or from persisted state — don't hijack it.
    // Otherwise navigating `home → /shows/[id] → home` would re-mount
    // this block, fire the effect, and (a) reopen the now-playing
    // drawer via setQueueAndPlay's auto-open, (b) clobber the user's
    // current track by resetting `currentTrack` to this block's index
    // 0 (both setQueueAndPlay and setQueue overwrite it).
    if (useAudioStore.getState().currentTrack) return;

    const audioTracks = trackRowsToTracks(tracks, { album, artist });
    if (config.autoPlay) {
      void setQueueAndPlay(audioTracks, 0);
    } else {
      setQueue(audioTracks);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Per-album accent for the waveform glow + EQ indicator.
  const accentByTrackId = useMemo(() => {
    const accent = album?.accent;
    return (id: string) => {
      if (!accent) return undefined;
      return tracks.some((t) => String(t.id) === id) ? accent : undefined;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [album?.accent, tracks.map((t) => t.id).join(',')]);

  return (
    <div className="rounded-2xl border border-border/60 bg-card/30 overflow-hidden">
      <LiveMiniPlayer accentByTrackId={accentByTrackId} />
    </div>
  );
}
