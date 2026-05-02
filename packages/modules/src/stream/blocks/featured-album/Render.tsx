import Link from 'next/link';

import type { BlockRenderProps } from '@modules-fm/module-kit';

import type { AlbumRow, TrackRow } from '../../server/types';
import { FeaturedAlbumPlay } from './Play';
import type { FeaturedAlbumConfig } from './schema';

export type FeaturedAlbumRenderData = {
  album: AlbumRow | null;
  tracks: TrackRow[];
  artist: string;
};

export function FeaturedAlbumRender({
  config,
  data,
}: BlockRenderProps<FeaturedAlbumConfig>) {
  const loaded = (data ?? null) as FeaturedAlbumRenderData | null;
  const album = loaded?.album ?? null;
  if (!album) return null;
  const tracks = loaded?.tracks ?? [];
  const artist = loaded?.artist ?? '';

  if (config.layout === 'hero') {
    return (
      <section
        data-module="stream"
        data-block="featured-album"
        data-layout="hero"
        className="relative isolate flex min-h-[420px] items-end overflow-hidden"
      >
        {album.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={album.coverUrl}
            alt=""
            className="absolute inset-0 -z-10 h-full w-full object-cover"
          />
        ) : null}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/55 to-black/15" />
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-6 py-12 text-white">
          <div className="text-xs uppercase tracking-wide opacity-80">
            Featured release
          </div>
          <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">
            {album.title}
          </h2>
          {album.genre ? (
            <p className="text-sm opacity-80">
              {album.genre} · {album.releaseDate}
            </p>
          ) : null}
          <FeaturedAlbumPlay
            album={album}
            tracks={tracks}
            artist={artist}
            tone="dark"
          />
        </div>
      </section>
    );
  }

  return (
    <section
      data-module="stream"
      data-block="featured-album"
      data-layout="card"
      className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-12"
    >
      <div className="border-border/60 bg-card flex flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:p-6">
        {album.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={album.coverUrl}
            alt=""
            className="aspect-square w-full max-w-56 rounded object-cover sm:w-56"
          />
        ) : (
          <div className="bg-muted aspect-square w-full max-w-56 rounded sm:w-56" />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h3 className="text-2xl font-bold tracking-tight">{album.title}</h3>
          <p className="text-muted-foreground text-sm">
            {album.genre ? `${album.genre} · ` : ''}
            {album.releaseDate}
          </p>
          {album.description ? (
            <p className="text-muted-foreground line-clamp-3 text-sm">
              {album.description}
            </p>
          ) : null}
          <FeaturedAlbumPlay
            album={album}
            tracks={tracks}
            artist={artist}
          />
          {config.showTracklist && tracks.length > 0 ? (
            <ul className="border-border/60 mt-3 flex flex-col gap-1 border-t pt-3">
              {tracks.map((t, i) => (
                <li
                  key={t.id}
                  className="text-muted-foreground flex items-center justify-between gap-2 text-sm"
                >
                  <span className="truncate">
                    <span className="text-muted-foreground/70 mr-2 font-mono text-xs">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    {t.title}
                  </span>
                  {t.durationSec ? (
                    <span className="font-mono text-xs">
                      {formatTrackDuration(t.durationSec)}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          <Link
            href={`/music/albums/${album.slug}`}
            className="text-muted-foreground mt-auto text-xs underline-offset-2 hover:underline"
          >
            Open album page →
          </Link>
        </div>
      </div>
    </section>
  );
}

function formatTrackDuration(s: number) {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}
