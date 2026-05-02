import Link from 'next/link';
import { notFound } from 'next/navigation';

import { resolveTenant } from '@modules-fm/tenant';

import { TrackDetailClient } from './TrackDetailClient';
import {
  MOCK_ALBUM_BY_ID,
  MOCK_TRACK_BY_SLUG,
} from '../server/mock-data';

export async function TrackDetail({
  params,
}: {
  params: Promise<{ host: string; trackSlug: string }>;
}) {
  const { host, trackSlug } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant) notFound();

  const track = MOCK_TRACK_BY_SLUG.get(trackSlug);
  if (!track) notFound();
  const album = track.albumId
    ? (MOCK_ALBUM_BY_ID.get(track.albumId) ?? null)
    : null;

  return (
    <article
      data-module="stream"
      data-page="track-detail"
      className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-12"
    >
      <header className="flex flex-col gap-2">
        <div className="text-muted-foreground text-xs uppercase tracking-wide">
          Track
        </div>
        <h1 className="text-4xl font-bold tracking-tight">{track.title}</h1>
        <p className="text-muted-foreground text-sm">
          {tenant.name}
          {album ? ` · ${album.title}` : ''}
        </p>
      </header>

      <TrackDetailClient track={track} album={album} artist={tenant.name} />

      {album ? (
        <Link
          href={`/music/albums/${album.slug}`}
          className="text-muted-foreground text-sm underline-offset-2 hover:underline"
        >
          ← Back to {album.title}
        </Link>
      ) : null}
    </article>
  );
}
