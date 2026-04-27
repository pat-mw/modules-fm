import Link from 'next/link';
import { unstable_cache } from 'next/cache';
import { notFound } from 'next/navigation';

import { resolveTenant } from '@modules-fm/tenant';
import { formatShowDateShort } from '@modules-fm/ui/lib/format';

import { loadAllShows, loadUpcomingShows } from '../server/queries';
import type { ShowsSettings } from '../settings';

/**
 * `/shows` listing — every upcoming gig the artist has posted, sorted
 * by their drag-reorder override and then chronologically.
 *
 * Honours `tenant.moduleSettings.shows.showPastShows` — when true,
 * past shows render alongside upcoming ones.
 */
export async function ShowsIndex({
  params,
}: {
  params: Promise<{ host: string }>;
}) {
  const { host } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant) notFound();

  const settings =
    (tenant.moduleSettings?.shows as ShowsSettings | undefined) ?? null;
  const timezone = settings?.timezone ?? 'UTC';
  const includePast = settings?.showPastShows ?? false;

  const tenantId = tenant.id;
  const load = unstable_cache(
    () => (includePast ? loadAllShows(tenantId) : loadUpcomingShows(tenantId)),
    ['shows:route:index', tenantId, String(includePast)],
    { tags: [`tenant:${tenantId}:shows`], revalidate: 300 },
  );
  const rows = await load();

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="text-4xl font-bold tracking-tight">
        {includePast ? 'Shows' : 'Upcoming shows'}
      </h1>

      {rows.length === 0 ? (
        <p className="text-muted-foreground mt-8">
          No shows posted yet.
        </p>
      ) : (
        <ul className="mt-8 flex flex-col gap-4">
          {rows.map((show) => (
            <li
              key={show.id}
              className="border-border/60 hover:bg-accent/30 rounded-lg border p-6 transition-colors"
            >
              <Link href={`/shows/${show.slug}`} className="block">
                <time className="text-muted-foreground text-sm">
                  {formatShowDateShort(show.startsAt, { timezone })}
                </time>
                <h2 className="mt-1 text-2xl font-semibold">{show.title}</h2>
                <p className="text-muted-foreground">
                  {show.venue} · {show.city}
                  {show.country ? `, ${show.country}` : ''}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
