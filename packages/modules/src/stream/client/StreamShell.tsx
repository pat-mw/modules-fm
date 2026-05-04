'use client';

import type { ReactNode } from 'react';

import { AudioProvider } from '@modules-fm/ui/audio';

import { PersistentMiniPlayer } from './PersistentMiniPlayer';
import { PersistentNowPlayingSheet } from './PersistentNowPlayingSheet';

/**
 * Site-wide audio shell mounted in `apps/web/app/s/[host]/layout.tsx`
 * when the `stream` module is enabled for the tenant. Provides the
 * single `AudioProvider` every block on the page composes against
 * (so playback state survives client-side navigation between tenant
 * pages) and renders the persistent mini-player at the bottom of
 * the viewport once a queue exists.
 *
 * `tracks={[]}` initialises an empty queue — the queue is populated
 * later by block interactions (e.g. clicking a play overlay on the
 * `featured-album` block).
 */
export function StreamShell({ children }: { children: ReactNode }) {
  return (
    <AudioProvider tracks={[]}>
      {children}
      <PersistentMiniPlayer />
      <PersistentNowPlayingSheet />
    </AudioProvider>
  );
}
