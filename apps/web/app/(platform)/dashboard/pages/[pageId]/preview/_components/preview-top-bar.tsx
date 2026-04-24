'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

/**
 * 42px strip for the preview route. Visual tokens mirror the builder
 * top-bar for continuity. Three regions:
 *   - Left: reserved (future brand mark / module dot).
 *   - Centre: `Previewing: {title}` in a muted pill.
 *   - Right: `← Back to editor` link → `/dashboard/pages/{pageId}`.
 *
 * Same-tab navigation is intentional — "Back to editor" only reads
 * right if the preview was opened in-place.
 */
export function PreviewTopBar({
  pageId,
  title,
}: {
  pageId: string;
  title: string;
}) {
  return (
    <header className="border-border bg-card flex h-[42px] shrink-0 items-center gap-3 border-b px-4">
      <div className="w-24" />
      <div className="flex flex-1 items-center justify-center">
        <span className="border-border bg-background text-muted-foreground inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-xs">
          <span className="font-mono uppercase tracking-[0.15em] text-[10px]">
            Previewing
          </span>
          <span className="text-foreground font-medium">{title}</span>
        </span>
      </div>
      <Link
        href={`/dashboard/pages/${pageId}`}
        className="text-muted-foreground hover:text-foreground inline-flex w-24 items-center justify-end gap-1.5 text-sm"
      >
        <ArrowLeft className="size-3.5" />
        Back to editor
      </Link>
    </header>
  );
}
