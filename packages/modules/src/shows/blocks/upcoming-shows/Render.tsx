import Link from 'next/link';

import type { BlockRenderProps } from '@modules-fm/module-kit';
import { formatShowDateShort } from '@modules-fm/ui/lib/format';

import type { UpcomingShowsRenderData } from '../../server/loaders';
import type { UpcomingShowsConfig } from './schema';

/**
 * Pure presentation component — receives pre-fetched rows + the
 * tenant's display timezone via `props.data` (populated by
 * `showsBlockLoaders['upcoming-shows']` in `server/loaders.ts`).
 *
 * Kept free of `@modules-fm/db` and `next/cache` imports so the
 * page-builder palette can pull `MODULE_REGISTRY` (and thus this
 * file) without dragging server-only modules into the client
 * bundle. The actual data fetch lives in the server-only sibling
 * `loaders.ts` and runs inside `<BlockListRenderer>`.
 */
export function UpcomingShowsRender({
  config,
  data,
}: BlockRenderProps<UpcomingShowsConfig>) {
  const loaded = (data ?? null) as UpcomingShowsRenderData | null;
  const rows = loaded?.rows ?? [];
  const timezone = loaded?.timezone ?? 'UTC';

  return (
    <section
      data-module="shows"
      data-block="upcoming-shows"
      className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-12"
    >
      {config.heading ? (
        <h2 className="text-3xl font-bold tracking-tight">{config.heading}</h2>
      ) : null}

      {rows.length === 0 ? (
        <p className="text-muted-foreground">No upcoming shows yet.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {rows.map((show) => (
            <li
              key={show.id}
              className="border-border/60 hover:bg-accent/30 rounded-lg border p-4 transition-colors"
            >
              <Link href={`/shows/${show.slug}`} className="block">
                <time className="text-muted-foreground text-sm">
                  {formatShowDateShort(show.startsAt, { timezone })}
                </time>
                <h3 className="mt-1 text-xl font-semibold">{show.title}</h3>
                <p className="text-muted-foreground text-sm">
                  {show.venue} · {show.city}
                  {show.country ? `, ${show.country}` : ''}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
