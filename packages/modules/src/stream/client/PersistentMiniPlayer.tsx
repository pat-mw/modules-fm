'use client';

import { LiveMiniPlayer } from '@modules-fm/ui/audio';
import { usePathname } from 'next/navigation';

import { trackIdToAccent } from './track-accent';

/**
 * Sticky mini-player visible on every tenant page when the `stream`
 * module is enabled. Hidden until the visitor first triggers play
 * (`<LiveMiniPlayer>` returns null when there's no current track).
 *
 * The accent map is supplied by `track-accent.ts` (mock-only today;
 * slice F replaces with a server-driven lookup).
 */
export function PersistentMiniPlayer() {
  // The music routes embed their own mini-player inside the
  // <StreamWindow> footer; suppress the global one there so they
  // don't double up. Off-music tenant pages still get the floating
  // sticky version so playback control follows the visitor across
  // the site.
  const pathname = usePathname();
  const isMusicRoute = pathname?.startsWith('/music') ?? false;

  if (isMusicRoute) return null;

  return (
    <div
      data-stream="mini-player"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto w-auto max-w-5xl"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <LiveMiniPlayer
        accentByTrackId={trackIdToAccent}
        className="rounded-2xl border border-border/60 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)]"
      />
    </div>
  );
}
