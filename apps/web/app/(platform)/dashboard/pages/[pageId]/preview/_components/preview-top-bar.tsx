'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

import type { PagePickerEntry } from '../../_components/builder-types';
import { PreviewPagePicker } from './preview-page-picker';

/**
 * 42px strip for the preview route. Visual tokens mirror the builder
 * top-bar for continuity. Three regions:
 *   - Left: `← Back to editor` link → `/dashboard/pages/{pageId}`.
 *   - Centre: preview page picker (muted pill, dropdown navigates
 *     to `/dashboard/pages/{other}/preview`).
 *   - Right: reserved (balances the centre flex).
 *
 * Same-tab navigation is intentional — "Back to editor" only reads
 * right if the preview was opened in-place.
 */
export function PreviewTopBar({
  pageId,
  title,
  pickerEntries,
}: {
  pageId: string;
  title: string;
  pickerEntries: PagePickerEntry[];
}) {
  return (
    <header className="border-border bg-card flex h-[42px] shrink-0 items-center gap-3 border-b px-4">
      <Link
        href={`/dashboard/pages/${pageId}`}
        className="text-muted-foreground hover:text-foreground inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm"
      >
        <ArrowLeft className="size-3.5" />
        Back to editor
      </Link>
      <div className="flex flex-1 items-center justify-center">
        <PreviewPagePicker
          currentId={pageId}
          currentTitle={title}
          entries={pickerEntries}
        />
      </div>
      <div aria-hidden className="w-[96px] shrink-0" />
    </header>
  );
}
