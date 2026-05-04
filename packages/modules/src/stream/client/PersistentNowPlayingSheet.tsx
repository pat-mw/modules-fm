'use client';

import { NowPlayingSheet } from '@modules-fm/ui/audio';

import { trackIdToAccent } from './track-accent';

/**
 * Tenant-shell mount for the mobile full-screen now-playing sheet.
 * Internally gated on `useIsMobile()` (inside `<NowPlayingSheet>`),
 * so on desktop this renders nothing — no drawer DOM, no overlay
 * listeners.
 *
 * Mounted at the `<StreamShell>` level so it's available on every
 * tenant page when the stream module is enabled — `/`, `/about`,
 * custom builder pages, AND the `/music/*` routes. Both the
 * `<StreamWindow>`'s embedded mini-player and the `<PersistentMiniPlayer>`
 * trigger the same store action (`setNowPlayingOpen(true)`), so a
 * single sheet at the shell handles every entry point.
 */
export function PersistentNowPlayingSheet() {
  return <NowPlayingSheet accentByTrackId={trackIdToAccent} />;
}
