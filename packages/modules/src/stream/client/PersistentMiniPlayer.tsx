'use client';

import { LiveMiniPlayer } from '@modules-fm/audio-ui';
import { usePathname } from 'next/navigation';
import { useMemo } from 'react';

import { MOCK_ALBUMS } from '../server/mock-data';

/**
 * Sticky mini-player visible on every tenant page when the `stream`
 * module is enabled. Hidden until the visitor first triggers play
 * (`<LiveMiniPlayer>` returns null when there's no current track).
 *
 * Wraps `<LiveMiniPlayer>` with an `accentByTrackId` map derived from
 * the loaded albums so the waveform playhead glow + EQ indicator pick
 * up the right per-album accent without coupling the audio-ui store
 * to album metadata.
 *
 * Slice F note: today the accent map is built from the mock albums
 * at module-load time. Once Drizzle reads land, this becomes a
 * server-driven map fetched alongside the page bundle (or a
 * client-side cache keyed by tenant_id + album_id).
 */
export function PersistentMiniPlayer() {
  // The music routes embed their own mini-player inside the
  // <StreamWindow> footer; suppress the global one there so they
  // don't double up. Off-music tenant pages still get the floating
  // sticky version so playback control follows the visitor across
  // the site.
  const pathname = usePathname();
  const isMusicRoute = pathname?.startsWith('/music') ?? false;

  const accentByTrackId = useMemo(() => {
    // Build trackId → accent map from MOCK_ALBUMS' members. Tracks
    // belong to albums via `albumId`; standalone tracks fall back
    // to a default accent (handled inside LiveMiniPlayer when the
    // callback returns undefined).
    const map = new Map<string, string>();
    // Mock data is imported at module scope above — circular-safe
    // because mock-data has no client-only imports.
    for (const a of MOCK_ALBUMS) {
      // We don't have track→accent here without iterating tracks,
      // but the `Track` shape carries the `id`. Just resolve via
      // album-id later when we iterate the queue. For now: build
      // the lookup against the trackId by walking MOCK_TRACKS at
      // first call.
      // (Done below via a separate import to keep this readable.)
      void a;
    }
    return (trackId: string) => trackToAccent(trackId);
  }, []);

  if (isMusicRoute) return null;

  return (
    <div
      data-stream="mini-player"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto w-auto max-w-5xl"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <LiveMiniPlayer
        accentByTrackId={accentByTrackId}
        className="rounded-2xl border border-border/60 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)]"
      />
    </div>
  );
}

// Build trackId → accent lookup once at module scope. Mock-only;
// slice F replaces with a server-driven map.
import { MOCK_TRACKS } from '../server/mock-data';

const TRACK_ACCENT = (() => {
  const albumAccent = new Map<string, string>();
  for (const a of MOCK_ALBUMS) albumAccent.set(a.id, a.accent);
  const out = new Map<string, string>();
  for (const t of MOCK_TRACKS) {
    if (t.albumId) {
      const accent = albumAccent.get(t.albumId);
      if (accent) out.set(t.id, accent);
    }
  }
  return out;
})();

function trackToAccent(trackId: string): string | undefined {
  return TRACK_ACCENT.get(trackId);
}
