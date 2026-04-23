'use client';

/**
 * Surfaces a "Changes pending" pill next to the page status on the
 * `/dashboard/pages` list when the local-first collection has unsaved
 * edits for the given pageId. Reads the same row the builder's
 * `DirtyBanner` reads — so the list stays in sync without a round-trip
 * to the server.
 *
 * Server-side row data comes from `pages.list()` (canonical); this
 * component only contributes an extra client-only signal layered on
 * top. It's safe for SSR: renders nothing until mounted + subscribed.
 */

import { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';

import { cn } from '@modules-fm/ui/lib/utils';

import {
  pageBuilderDraftCollection,
  type PageBuilderDraftRow,
} from '../../../../../../collections/page-builder-draft';

export function DirtyPill({
  pageId,
  className,
}: {
  pageId: string;
  className?: string;
}) {
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const read = () => {
      const row = pageBuilderDraftCollection.get(pageId) as
        | PageBuilderDraftRow
        | undefined;
      setIsDirty(row?.isDirty === true);
    };
    (async () => {
      await pageBuilderDraftCollection.preload();
      if (cancelled) return;
      read();
    })();
    const sub = pageBuilderDraftCollection.subscribeChanges(() => read());
    return () => {
      cancelled = true;
      sub.unsubscribe();
    };
  }, [pageId]);

  if (!isDirty) return null;

  return (
    <span
      title="You have unsaved local changes for this page"
      className={cn(
        'border-primary/30 bg-primary/10 text-primary inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium tracking-wide uppercase',
        className,
      )}
    >
      <AlertCircle className="size-3" />
      Changes pending
    </span>
  );
}
