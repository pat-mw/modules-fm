'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@modules-fm/ui/components/tabs';

import {
  MOCK_ALBUMS_BY_RELEASE,
  MOCK_TRACKS,
} from '../server/mock-data';
import type { AlbumRow, TrackRow } from '../server/types';
import { AlbumsTab } from './AlbumsTab';
import { TracksTab } from './TracksTab';

/**
 * Dashboard Manager UI for the `stream` module.
 *
 * Slice E ships this as a **mocked** manager — local React state
 * seeded from `mock-data.ts`, with edits / reorders persisted only
 * for the lifetime of the page. Slice G wires the upload pipeline;
 * slice H wires real CRUD against `m_stream_*` Drizzle tables.
 *
 * Two tabs, mirroring the design doc (`update_02.md` §6):
 *   - **Albums** — list + edit-in-place fields + drag-reorder of
 *     tracks within an album drawer.
 *   - **Tracks** — flat list of every track, with simple edit fields.
 *
 * The Settings tab is rendered by the parent
 * `/dashboard/modules/[moduleSlug]` page via `module.dashboard.Settings`,
 * so Manager doesn't double-up. Keeping a single source of settings
 * UI also matches the convention `shows` already established.
 */
export function StreamManager() {
  // Seed once. Edits live entirely client-side until slice H.
  const [albums, setAlbums] = useState<AlbumRow[]>(() =>
    [...MOCK_ALBUMS_BY_RELEASE],
  );
  const [tracks, setTracks] = useState<TrackRow[]>(() => [...MOCK_TRACKS]);

  return (
    <div className="flex flex-col gap-3">
      <div className="border-amber-300/50 bg-amber-50/60 dark:border-amber-300/30 dark:bg-amber-300/10 rounded-md border px-3 py-2 text-xs">
        Mocked manager — edits, reorders, and deletions persist only
        for this page. Real persistence (uploads, Drizzle CRUD) ships
        with slices G + H.
      </div>
      <Tabs defaultValue="albums" className="w-full">
        <TabsList>
          <TabsTrigger value="albums">Albums</TabsTrigger>
          <TabsTrigger value="tracks">Tracks</TabsTrigger>
        </TabsList>
        <TabsContent value="albums" className="pt-4">
          <AlbumsTab
            albums={albums}
            tracks={tracks}
            onAlbumsChange={setAlbums}
            onTracksChange={setTracks}
            onMutated={() => toast.info('Saved (mocked)')}
          />
        </TabsContent>
        <TabsContent value="tracks" className="pt-4">
          <TracksTab
            tracks={tracks}
            albums={albums}
            onTracksChange={setTracks}
            onMutated={() => toast.info('Saved (mocked)')}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
