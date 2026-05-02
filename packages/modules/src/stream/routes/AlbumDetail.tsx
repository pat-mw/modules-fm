import { notFound } from 'next/navigation';

import { resolveTenant } from '@modules-fm/tenant';

import { AlbumDetailClient } from './AlbumDetailClient';
import {
  MOCK_ALBUM_BY_SLUG,
  tracksForAlbum,
} from '../server/mock-data';

export async function AlbumDetail({
  params,
}: {
  params: Promise<{ host: string; albumSlug: string }>;
}) {
  const { host, albumSlug } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant) notFound();

  const album = MOCK_ALBUM_BY_SLUG.get(albumSlug);
  if (!album) notFound();
  const tracks = tracksForAlbum(album.id);

  return (
    <article
      data-module="stream"
      data-page="album-detail"
      className="mx-auto flex max-w-4xl flex-col gap-8 px-6 py-12"
    >
      <header className="grid gap-6 sm:grid-cols-[16rem_1fr]">
        {album.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={album.coverUrl}
            alt=""
            className="aspect-square w-full rounded object-cover"
          />
        ) : (
          <div className="bg-muted aspect-square w-full rounded" />
        )}
        <div className="flex flex-col gap-2">
          <div className="text-muted-foreground text-xs uppercase tracking-wide">
            Album
          </div>
          <h1 className="text-4xl font-bold tracking-tight">{album.title}</h1>
          <p className="text-muted-foreground text-sm">
            {tenant.name}
            {album.genre ? ` · ${album.genre}` : ''}
            {' · '}
            {album.releaseDate}
          </p>
          {album.description ? (
            <p className="text-muted-foreground mt-2 text-sm">
              {album.description}
            </p>
          ) : null}
          {album.externalLinks &&
          Object.keys(album.externalLinks).length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-2">
              {Object.entries(album.externalLinks).map(([k, href]) => (
                <li key={k}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="border-border bg-background hover:bg-accent/30 inline-flex items-center rounded-md border px-3 py-1 text-xs capitalize"
                  >
                    {k}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </header>

      <AlbumDetailClient album={album} tracks={tracks} artist={tenant.name} />
    </article>
  );
}
