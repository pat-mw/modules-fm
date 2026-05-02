import Link from 'next/link';

import type { BlockRenderProps } from '@modules-fm/module-kit';

import type { AlbumRow } from '../../server/types';
import type { DiscographyGridConfig } from './schema';

export type DiscographyGridRenderData = {
  albums: AlbumRow[];
  artist: string;
};

const COL_CLASS: Record<DiscographyGridConfig['columns'], string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-2 sm:grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4',
};

export function DiscographyGridRender({
  config,
  data,
}: BlockRenderProps<DiscographyGridConfig>) {
  const loaded = (data ?? null) as DiscographyGridRenderData | null;
  const albums = loaded?.albums ?? [];

  return (
    <section
      data-module="stream"
      data-block="discography-grid"
      className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-12"
    >
      {config.heading ? (
        <h2 className="text-3xl font-bold tracking-tight">{config.heading}</h2>
      ) : null}

      {albums.length === 0 ? (
        <p className="text-muted-foreground">No releases yet.</p>
      ) : (
        <ul
          className={`grid gap-4 ${COL_CLASS[config.columns]}`}
          data-testid="discography-grid"
        >
          {albums.map((a) => (
            <li key={a.id} data-album-slug={a.slug}>
              <Link
                href={`/music/albums/${a.slug}`}
                className="group flex flex-col gap-2"
              >
                {a.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={a.coverUrl}
                    alt=""
                    className="aspect-square w-full rounded object-cover transition-opacity group-hover:opacity-90"
                  />
                ) : (
                  <div className="bg-muted aspect-square w-full rounded" />
                )}
                <div className="flex flex-col gap-0.5">
                  <h3 className="truncate text-sm font-semibold">{a.title}</h3>
                  <time className="text-muted-foreground text-xs">
                    {a.releaseDate.slice(0, 4)}
                  </time>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
