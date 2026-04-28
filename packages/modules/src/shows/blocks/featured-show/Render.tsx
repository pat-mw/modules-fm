import Link from 'next/link';

import type { BlockRenderProps } from '@modules-fm/module-kit';
import { AssetImageBare } from '@modules-fm/ui/components/blocks/asset-image-bare';
import { formatShowDate } from '@modules-fm/ui/lib/format';

import type { FeaturedShowRenderData } from '../../server/loaders';
import type { FeaturedShowConfig } from './schema';

/**
 * Pure presentation. Server fetch + cache wrapping live in
 * `server/loaders.ts`'s `loadFeaturedShowBlockData`; this component
 * only renders. Same client-bundle reason as `upcoming-shows`.
 *
 * Three states:
 *   1. No `showId` configured → muted placeholder.
 *   2. `showId` doesn't resolve → "show not found" placeholder.
 *   3. Show valid → hero band with cover, date, title, venue, CTAs.
 */
export function FeaturedShowRender({
  config,
  data,
}: BlockRenderProps<FeaturedShowConfig>) {
  const loaded = (data ?? null) as FeaturedShowRenderData | null;
  const timezone = loaded?.timezone ?? 'UTC';
  const show = loaded?.show ?? null;
  const coverStorageKey = loaded?.coverStorageKey ?? null;

  if (!config.showId) {
    return (
      <section
        data-module="shows"
        data-block="featured-show"
        className="border-border/40 mx-auto my-8 flex max-w-3xl flex-col items-center gap-2 rounded-lg border border-dashed px-6 py-16 text-center"
      >
        <p className="text-muted-foreground text-sm">
          No show picked yet — choose one in the editor.
        </p>
      </section>
    );
  }

  if (!show) {
    return (
      <section
        data-module="shows"
        data-block="featured-show"
        className="border-border/40 mx-auto my-8 flex max-w-3xl flex-col items-center gap-2 rounded-lg border border-dashed px-6 py-16 text-center"
      >
        <p className="text-muted-foreground text-sm">
          Show not found — pick a different one in the editor.
        </p>
      </section>
    );
  }

  return (
    <section
      data-module="shows"
      data-block="featured-show"
      className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-16"
    >
      {coverStorageKey ? (
        <AssetImageBare
          storageKey={coverStorageKey}
          alt={show.title}
          width={1200}
          height={630}
          className="aspect-[16/9] w-full rounded-lg object-cover"
          sizes="(max-width: 768px) 100vw, 768px"
          priority
        />
      ) : null}
      <div className="flex flex-col gap-2">
        <time className="text-muted-foreground text-sm">
          {formatShowDate(show.startsAt, { timezone })}
        </time>
        <h2 className="text-4xl font-bold tracking-tight">{show.title}</h2>
        <p className="text-muted-foreground">
          {show.venue} · {show.city}
          {show.country ? `, ${show.country}` : ''}
        </p>
      </div>
      <div className="flex gap-3">
        <Link
          href={`/shows/${show.slug}`}
          className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex items-center rounded-md px-4 py-2 text-sm font-medium transition-colors"
        >
          View details
        </Link>
        {show.ticketUrl ? (
          <a
            href={show.ticketUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="border-border hover:bg-accent inline-flex items-center rounded-md border px-4 py-2 text-sm font-medium transition-colors"
          >
            Get tickets
          </a>
        ) : null}
      </div>
    </section>
  );
}
