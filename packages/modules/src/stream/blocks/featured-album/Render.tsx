import type { BlockRenderProps } from '@modules-fm/module-kit';

import type { AlbumRow, TrackRow } from '../../server/types';
import { FeaturedAlbumClient } from './Client';
import type { FeaturedAlbumConfig } from './schema';

export type FeaturedAlbumRenderData = {
  album: AlbumRow | null;
  tracks: TrackRow[];
  artist: string;
};

/**
 * Thin RSC shell: resolve the loaded data, hand off to the
 * `<FeaturedAlbumClient>` island that composes the audio-ui
 * `<AlbumCard variant="feature">` primitive against the audio store.
 *
 * The block returns nothing when no album is picked or the picked
 * album is missing — matches the "skip when there's nothing to show"
 * convention.
 *
 * The schema's `layout` discriminator (`hero` | `card`) is now a
 * no-op: both render the same `feature` variant. Kept for backwards
 * compatibility on existing tenant configs; will retire on the next
 * block-version bump.
 */
export function FeaturedAlbumRender({
  config,
  data,
}: BlockRenderProps<FeaturedAlbumConfig>) {
  const loaded = (data ?? null) as FeaturedAlbumRenderData | null;
  const album = loaded?.album ?? null;
  if (!album) return null;
  const tracks = loaded?.tracks ?? [];
  const artist = loaded?.artist ?? '';

  return (
    <section
      data-module="stream"
      data-block="featured-album"
      data-layout={config.layout}
      className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-12"
    >
      <FeaturedAlbumClient
        config={config}
        album={album}
        tracks={tracks}
        artist={artist}
      />
    </section>
  );
}
