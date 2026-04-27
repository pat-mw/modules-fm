'use client';

import { useQuery } from '@tanstack/react-query';
import type { RouterClient } from '@orpc/server';

import type { BlockEditorProps } from '@modules-fm/module-kit';
import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';
import { Label } from '@modules-fm/ui/components/label';
import {
  NativeSelect,
  NativeSelectOption,
} from '@modules-fm/ui/components/native-select';

import type { Show } from '../../schema';
import type { showsRouter } from '../../server/orpc';
import type { FeaturedShowConfig } from './schema';

/**
 * Featured-show Editor: dropdown picker over the artist's shows.
 *
 * Reuses the dashboard-side `modules.shows.list` procedure rather
 * than introducing a separate "picker" surface — the same data that
 * powers the Manager populates this dropdown. The cast on
 * `useModuleOrpc<...>()` narrows the appRouter shape to just the
 * shows surface this Editor cares about; module-kit doesn't know
 * about the appRouter type, so the cast is local to the call site.
 *
 * Empty-state copy points the artist at the Manager when no shows
 * exist yet.
 */
type ShowsClient = RouterClient<{
  modules: {
    shows: { list: typeof showsRouter.list };
  };
}>;

export function FeaturedShowEditor({
  config,
  onChange,
}: BlockEditorProps<FeaturedShowConfig>) {
  // Cast to a router-shape that includes `modules.shows.list`. Safe
  // at runtime because the appRouter is composed in
  // `@modules-fm/router` to include exactly this surface.
  const orpcClient = useModuleOrpc() as ShowsClient | null;

  const showsQuery = useQuery({
    queryKey: ['featured-show', 'shows', 'list'],
    queryFn: async (): Promise<Show[]> => {
      if (!orpcClient) return [];
      return orpcClient.modules.shows.list({ includePast: true }) as Promise<Show[]>;
    },
    enabled: orpcClient !== null,
    staleTime: 30_000,
  });

  const shows = showsQuery.data ?? [];

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="featured-show-id">Show</Label>
        {shows.length === 0 && !showsQuery.isLoading ? (
          <p className="text-muted-foreground text-sm">
            No shows yet. Create one in{' '}
            <a className="underline" href="/dashboard/modules/shows">
              /dashboard/modules/shows
            </a>{' '}
            then come back.
          </p>
        ) : (
          <NativeSelect
            id="featured-show-id"
            value={config.showId}
            onChange={(e) => onChange({ ...config, showId: e.target.value })}
            disabled={showsQuery.isLoading}
          >
            <NativeSelectOption value="">— Pick a show —</NativeSelectOption>
            {shows.map((s) => (
              <NativeSelectOption key={s.id} value={s.id}>
                {s.title} — {new Date(s.startsAt).toLocaleDateString()}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </div>
    </div>
  );
}
