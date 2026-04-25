'use client';

/**
 * Preview canvas — renders the local draft (or server fallback) for a
 * page without builder chrome. Read-only.
 *
 * Hydration order on mount:
 *   1. Subscribe to `pageBuilderDraftCollection` for this pageId.
 *   2. If a row exists, render `row.draft.blocks` + `row.draft.page.title`.
 *      `isDirty` is ignored — a draft is the newest-known local state
 *      regardless of dirty flag.
 *   3. If no row (fresh device / cleared storage / incognito),
 *      render the server-canonical fallback from RSC props.
 *
 * Block rendering mirrors the public tenant renderer
 * (`app/s/[host]/[[...slug]]/page.tsx`) — `runMigrations` walk,
 * `schema.safeParse`, skip-and-warn on failure — so a synced page
 * renders structurally identically to the public site, modulo the
 * top bar. Two deliberate divergences:
 *   - No `status === 'published'` gate (draft pages preview too).
 *   - No tenant-enabled-modules filter (artist sees their whole
 *     draft, even blocks from modules they've since disabled).
 */

import { useEffect, useMemo, useState } from 'react';

import type { ResolvedTenant } from '@modules-fm/orpc';
import { cn } from '@modules-fm/ui/lib/utils';

import { BlockListRenderer } from '../../../../../../../lib/block-rendering/block-list-renderer';
import {
  pageBuilderDraftCollection,
  type PageBuilderDraftRow,
} from '../../../../../../../collections/page-builder-draft';
import type {
  BuilderBlock,
  PageMeta,
  PagePickerEntry,
  ThemePreviewAssets,
} from '../../_components/builder-types';
import { PreviewTopBar } from './preview-top-bar';

export function PreviewCanvas({
  pageId,
  fallbackPage,
  fallbackBlocks,
  pickerEntries,
  tenant,
  themePreview,
}: {
  pageId: string;
  fallbackPage: PageMeta;
  fallbackBlocks: BuilderBlock[];
  pickerEntries: PagePickerEntry[];
  tenant: ResolvedTenant;
  themePreview: ThemePreviewAssets;
}) {
  // Manual `useState + subscribeChanges` rather than `useLiveQuery` —
  // the latter wraps `useSyncExternalStore` unconditionally and the
  // localStorage sync can't provide a server snapshot. Same pattern
  // `BuilderProvider` uses; see builder-context.tsx. `preload()` is
  // required to rehydrate from localStorage before the first `.get()`
  // — without it, a fresh `get(pageId)` returns undefined even when
  // the row exists in storage.
  const [row, setRow] = useState<PageBuilderDraftRow | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    const update = () => {
      if (cancelled) return;
      const next = pageBuilderDraftCollection.get(pageId) as
        | PageBuilderDraftRow
        | undefined;
      setRow(next);
    };
    void pageBuilderDraftCollection.preload().then(() => {
      update();
    });
    const sub = pageBuilderDraftCollection.subscribeChanges(() => update());
    return () => {
      cancelled = true;
      sub.unsubscribe();
    };
  }, [pageId]);

  const { title, blocks } = useMemo(() => {
    if (row) {
      const sorted = [...row.draft.blocks].sort(
        (a, b) => a.position - b.position,
      );
      return { title: row.draft.page.title, blocks: sorted };
    }
    const sorted = [...fallbackBlocks].sort(
      (a, b) => a.position - b.position,
    );
    return { title: fallbackPage.title, blocks: sorted };
  }, [row, fallbackPage, fallbackBlocks]);

  return (
    <>
      <PreviewTopBar pageId={pageId} title={title} pickerEntries={pickerEntries} />
      {themePreview.css ? (
        <style dangerouslySetInnerHTML={{ __html: themePreview.css }} />
      ) : null}
      {themePreview.fontsHref ? (
        <link rel="stylesheet" href={themePreview.fontsHref} />
      ) : null}
      <main
        data-theme-preview=""
        className={cn(
          'bg-background text-foreground flex-1 overflow-y-auto',
          themePreview.isDark && 'dark',
        )}
      >
        <BlockListRenderer
          blocks={blocks}
          tenant={tenant}
          logTag="preview"
        />
      </main>
    </>
  );
}
