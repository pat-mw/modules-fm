import Link from 'next/link';
import { notFound } from 'next/navigation';

import { resolveTenant } from '@modules-fm/tenant';

import {
  MOCK_ALBUMS_BY_RELEASE,
  MOCK_TRACKS,
  tracksForAlbum,
} from '../server/mock-data';
import { MusicIndexLatestPlay } from './MusicIndexLatestPlay';

/**
 * `/music` — discography page. Layout:
 *   - Latest release card (cover + title + meta + Play / Open CTAs)
 *   - Discography grid (every album newest-first)
 *   - Standalone tracks list (tracks with no album, if any)
 *
 * Slice E final: this page reads mock data via the same source the
 * server loaders + procedures use, so it stays in sync with the
 * blocks. Slice F will move both behind a shared `queries.ts`.
 */
export async function MusicIndex({
  params,
}: {
  params: Promise<{ host: string }>;
}) {
  const { host } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant) notFound();

  const albums = MOCK_ALBUMS_BY_RELEASE;
  const latest = albums[0] ?? null;
  const latestTracks = latest ? tracksForAlbum(latest.id) : [];
  const standaloneTracks = MOCK_TRACKS.filter((t) => t.albumId === null);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-12 px-6 py-12">
      <header>
        <h1 className="text-4xl font-bold tracking-tight">Music</h1>
        <p className="text-muted-foreground mt-1">
          {tenant.name}'s catalog.
        </p>
      </header>

      {latest ? (
        <section
          data-section="latest-release"
          className="border-border/60 bg-card flex flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:p-6"
        >
          {latest.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={latest.coverUrl}
              alt=""
              className="aspect-square w-full max-w-56 rounded object-cover sm:w-56"
            />
          ) : (
            <div className="bg-muted aspect-square w-full max-w-56 rounded sm:w-56" />
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="text-muted-foreground text-xs uppercase tracking-wide">
              Latest release
            </div>
            <h2 className="text-3xl font-bold tracking-tight">{latest.title}</h2>
            <p className="text-muted-foreground text-sm">
              {latest.genre ? `${latest.genre} · ` : ''}
              {latest.releaseDate}
            </p>
            {latest.description ? (
              <p className="text-muted-foreground line-clamp-3 text-sm">
                {latest.description}
              </p>
            ) : null}
            <MusicIndexLatestPlay
              album={latest}
              tracks={latestTracks}
              artist={tenant.name}
            />
          </div>
        </section>
      ) : null}

      <section data-section="discography-grid" className="flex flex-col gap-4">
        <h2 className="text-2xl font-bold tracking-tight">Discography</h2>
        {albums.length === 0 ? (
          <p className="text-muted-foreground">No releases yet.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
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
                  <h3 className="truncate text-sm font-semibold">{a.title}</h3>
                  <time className="text-muted-foreground text-xs">
                    {a.releaseDate.slice(0, 4)}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {standaloneTracks.length > 0 ? (
        <section data-section="standalone-tracks" className="flex flex-col gap-3">
          <h2 className="text-2xl font-bold tracking-tight">Singles</h2>
          <ul className="border-border/60 divide-border/50 rounded-lg border divide-y">
            {standaloneTracks.map((t) => (
              <li
                key={t.id}
                className="hover:bg-accent/30 flex items-center justify-between gap-3 px-4 py-3 transition-colors"
              >
                <Link
                  href={`/music/tracks/${t.slug}`}
                  className="min-w-0 flex-1 truncate text-sm font-medium"
                >
                  {t.title}
                </Link>
                {t.durationSec ? (
                  <span className="text-muted-foreground font-mono text-xs">
                    {Math.floor(t.durationSec / 60)}:
                    {String(t.durationSec % 60).padStart(2, '0')}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
