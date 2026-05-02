import type { BlockRenderProps } from '@modules-fm/module-kit';

import type { AlbumRow, TrackRow } from '../../server/types';
import { LatestReleasePlayCta } from './PlayCta';
import type { LatestReleaseConfig } from './schema';

export type LatestReleaseRenderData = {
  album: AlbumRow | null;
  tracks: TrackRow[];
  artist: string;
};

/**
 * Renders the artist's most recent release as a hero-card. Pure RSC —
 * receives the resolved album + its tracks via `props.data` (loaded by
 * the server loader) so the client `useData` hook can mirror the same
 * shape inside the page-builder canvas.
 *
 * Empty state: if `album` is null (artist has no releases yet) the
 * block renders nothing, matching the "skip when there's nothing to
 * show" convention.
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
        <h2 className="text-3xl font-bold tracking-tight">{config.heading}</h2>
      ) : null}

      <div className="border-border/60 bg-card flex flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:p-6">
        {album.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={album.coverUrl}
            alt=""
            className="aspect-square w-full max-w-48 rounded object-cover sm:w-48"
          />
        ) : (
          <div className="bg-muted aspect-square w-full max-w-48 rounded sm:w-48" />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="text-muted-foreground text-xs uppercase tracking-wide">
            Latest release
          </div>
          <h3 className="text-2xl font-bold tracking-tight">{album.title}</h3>
          {album.genre ? (
            <p className="text-muted-foreground text-sm">
              {album.genre} · {album.releaseDate}
            </p>
          ) : (
            <p className="text-muted-foreground text-sm">{album.releaseDate}</p>
          )}
          {album.description ? (
            <p className="text-muted-foreground line-clamp-3 text-sm">
              {album.description}
            </p>
          ) : null}
          <LatestReleasePlayCta
            cta={config.cta}
            album={album}
            tracks={tracks}
            artist={artist}
          />
        </div>
      </div>
    </section>
  );
}
