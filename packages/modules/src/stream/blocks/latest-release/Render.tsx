import type { BlockRenderProps } from '@modules-fm/module-kit';

import type { AlbumRow, TrackRow } from '../../server/types';
import { LatestReleaseClient } from './Client';
import type { LatestReleaseConfig } from './schema';

export type LatestReleaseRenderData = {
  album: AlbumRow | null;
  tracks: TrackRow[];
  artist: string;
};

/**
 * Thin RSC shell. Defers the visuals to `<LatestReleaseClient>` so the
 * `<AlbumCard variant="feature">` primitive composes against the audio
 * store. Same primitive the `/music` route uses for its hero — both
 * surfaces share visual language.
 *
 * Empty state: if `album` is null the block renders nothing.
 */
export function LatestReleaseRender({
  config,
  data,
}: BlockRenderProps<LatestReleaseConfig>) {
  const loaded = (data ?? null) as LatestReleaseRenderData | null;
  const album = loaded?.album ?? null;
  if (!album) return null;
  const tracks = loaded?.tracks ?? [];
  const artist = loaded?.artist ?? '';

  return (
    <section
      data-module="stream"
      data-block="latest-release"
      className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-12"
    >
      {config.heading ? (
        <h2 className="text-foreground text-3xl font-bold tracking-tight">
          {config.heading}
        </h2>
      ) : null}
      <LatestReleaseClient
        config={config}
        album={album}
        tracks={tracks}
        artist={artist}
      />
    </section>
  );
}
