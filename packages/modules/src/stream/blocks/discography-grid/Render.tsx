import type { BlockRenderProps } from '@modules-fm/module-kit';

import type { AlbumRow } from '../../server/types';
import { DiscographyGridClient } from './Client';
import type { DiscographyGridConfig } from './schema';

export type DiscographyGridRenderData = {
  albums: AlbumRow[];
  artist: string;
};

export function DiscographyGridRender({
  config,
  data,
}: BlockRenderProps<DiscographyGridConfig>) {
  const loaded = (data ?? null) as DiscographyGridRenderData | null;
  const albums = loaded?.albums ?? [];
  const artist = loaded?.artist ?? '';

  return (
    <section
      data-module="stream"
      data-block="discography-grid"
      className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-12"
    >
      {config.heading ? (
        <h2 className="text-foreground text-3xl font-bold tracking-tight">
          {config.heading}
        </h2>
      ) : null}
      {albums.length === 0 ? (
        <p className="text-muted-foreground">No releases yet.</p>
      ) : (
        <DiscographyGridClient
          albums={albums}
          artist={artist}
          columns={config.columns}
        />
      )}
    </section>
  );
}
