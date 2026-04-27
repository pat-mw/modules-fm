import { unstable_cache } from 'next/cache';
import { notFound } from 'next/navigation';

import { resolveTenant } from '@modules-fm/tenant';
import { AssetImage } from '@modules-fm/ui/components/blocks/asset-image';
import { Markdown } from '@modules-fm/ui/components/markdown';
import { formatShowDate } from '@modules-fm/ui/lib/format';

import { loadShowBySlug } from '../server/queries';
import type { ShowsSettings } from '../settings';

/**
 * `/shows/[showSlug]` detail page. Renders cover image (when set),
 * timezone-formatted date, venue, markdown description, and the
 * ticket-url CTA.
 *
 * Cache tag is per-show: `tenant:{id}:shows:{showId}`. Update +
 * remove handlers in the router bust this exact tag.
 */
export async function ShowPage({
  params,
}: {
  params: Promise<{ host: string; showSlug: string }>;
}) {
  const { host, showSlug } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant) notFound();

  const tenantId = tenant.id;
  const slug = decodeURIComponent(showSlug);
  const load = unstable_cache(
    () => loadShowBySlug(tenantId, slug),
    ['shows:route:detail', tenantId, slug],
    { tags: [`tenant:${tenantId}:shows`], revalidate: 300 },
  );
  const show = await load();
  if (!show) notFound();

  const settings =
    (tenant.moduleSettings?.shows as ShowsSettings | undefined) ?? null;
  const timezone = settings?.timezone ?? 'UTC';

  return (
    <article className="mx-auto max-w-3xl px-6 py-12">
      {show.coverAssetId ? (
        <AssetImage
          assetId={show.coverAssetId}
          tenantId={tenantId}
          alt={show.title}
          className="mb-8 aspect-[16/9] w-full rounded-lg object-cover"
          sizes="(max-width: 768px) 100vw, 768px"
          priority
        />
      ) : null}

      <time className="text-muted-foreground text-sm">
        {formatShowDate(show.startsAt, { timezone })}
      </time>
      <h1 className="mt-2 text-4xl font-bold tracking-tight md:text-5xl">
        {show.title}
      </h1>
      <p className="text-muted-foreground mt-2 text-xl">
        {show.venue} · {show.city}
        {show.country ? `, ${show.country}` : ''}
      </p>

      {show.description ? (
        <div className="mt-8">
          <Markdown>{show.description}</Markdown>
        </div>
      ) : null}

      {show.ticketUrl ? (
        <a
          href={show.ticketUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-primary text-primary-foreground hover:bg-primary/90 mt-8 inline-flex items-center rounded-md px-6 py-3 text-base font-medium transition-colors"
        >
          Get tickets
        </a>
      ) : null}
    </article>
  );
}
