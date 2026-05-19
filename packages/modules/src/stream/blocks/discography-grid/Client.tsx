'use client';

import { AlbumCard, useAudioStore } from '@modules-fm/ui/audio';
import { useRouter } from 'next/navigation';

import type { AlbumRow } from '../../server/types';
import type { DiscographyGridConfig } from './schema';

const COL_CLASS: Record<DiscographyGridConfig['columns'], string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-2 sm:grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4',
};

/**
 * Grid of `<AlbumCard variant="tile">` items. Tile variant has a
 * hover-revealed Play FAB; clicking it dispatches into the audio
 * store, while clicking elsewhere on the tile navigates to the album
 * detail route.
 *
 * The block is a tenant-site catalog; we don't (yet) prefetch the
 * tracks for each album. The hover Play FAB only appears when this
 * block knows there are playable tracks — for now we always show it
 * and the album-detail page handles the queue. Slice F replaces this
 * with a server-driven `tracksByAlbumId` map so the FAB can short-
 * circuit to the audio store directly.
 */
export function DiscographyGridClient({
  albums,
  artist,
  columns,
}: {
  albums: AlbumRow[];
  artist: string;
  columns: DiscographyGridConfig['columns'];
}) {
  const router = useRouter();
  const setQueue = useAudioStore((s) => s.setQueue);

  return (
    <ul
      className={`grid gap-4 ${COL_CLASS[columns]}`}
      data-testid="discography-grid"
    >
      {albums.map((a) => (
        <li key={a.id} data-album-slug={a.slug}>
          <AlbumCard
            variant="tile"
            album={{
              id: a.id,
              name: a.title,
              artist,
              cover: a.coverUrl,
              accent: a.accent,
              lastUpdated: a.releaseDate.slice(0, 4),
              label: a.title.toUpperCase(),
            }}
            onOpen={() => router.push(`/music/albums/${a.slug}`)}
            onPlay={() => {
              // No track manifest yet — clear the current queue and send
              // the visitor to the album page where they can pick a track
              // (or hit Play on the album header). Slice F lights this up
              // with a real onPlay → setQueueAndPlay path once the grid
              // loader yields tracks alongside albums.
              setQueue([]);
              router.push(`/music/albums/${a.slug}`);
            }}
          />
        </li>
      ))}
    </ul>
  );
}
