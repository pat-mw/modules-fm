import type { BlockRenderProps } from '@modules-fm/module-kit';

import type { AlbumRow, TrackRow } from '../../server/types';
import { MiniPlayerBlockClient } from './Client';
import type { MiniPlayerBlockConfig } from './schema';

export type MiniPlayerBlockRenderData = {
  album: AlbumRow | null;
  tracks: TrackRow[];
  artist: string;
};

export function MiniPlayerBlockRender({
  config,
  data,
}: BlockRenderProps<MiniPlayerBlockConfig>) {
  const loaded = (data ?? null) as MiniPlayerBlockRenderData | null;
  const tracks = loaded?.tracks ?? [];
  if (tracks.length === 0) return null;

  return (
    <section
      data-module="stream"
      data-block="mini-player"
      className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-12"
    >
      <MiniPlayerBlockClient
        config={config}
        tracks={tracks}
        album={loaded?.album ?? null}
        artist={loaded?.artist ?? ''}
      />
    </section>
  );
}
