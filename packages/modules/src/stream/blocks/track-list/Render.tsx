import type { BlockRenderProps } from '@modules-fm/module-kit';

import type { TrackRow } from '../../server/types';
import { TrackListClient } from './Client';
import type { TrackListConfig } from './schema';

export type TrackListRenderData = {
  tracks: TrackRow[];
  artist: string;
};

export function TrackListRender({
  config,
  data,
}: BlockRenderProps<TrackListConfig>) {
  const loaded = (data ?? null) as TrackListRenderData | null;
  const tracks = loaded?.tracks ?? [];
  const artist = loaded?.artist ?? '';

  return (
    <section
      data-module="stream"
      data-block="track-list"
      className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-12"
    >
      {config.heading ? (
        <h2 className="text-2xl font-bold tracking-tight">{config.heading}</h2>
      ) : null}
      {tracks.length === 0 ? (
        <p className="text-muted-foreground">No tracks selected.</p>
      ) : (
        <TrackListClient tracks={tracks} artist={artist} media={config.media} />
      )}
    </section>
  );
}
