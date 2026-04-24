'use client';

import Link from 'next/link';
import { Check, ChevronsUpDown } from 'lucide-react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@modules-fm/ui/components/dropdown-menu';

import { PageStatusPill } from '../../../../(shell)/pages/_components/status-pill';
import type { PagePickerEntry } from '../../_components/builder-types';

/**
 * Preview-route page picker. Same dropdown pattern as the builder's
 * {@link '../../_components/page-picker'} but:
 *
 *   - Trigger matches the preview's muted pill styling (border +
 *     `bg-background`, `PREVIEWING` label prefix) rather than the
 *     builder's card pill.
 *   - Items navigate to `/dashboard/pages/{id}/preview` so the user
 *     stays in preview mode when switching pages.
 */
export function PreviewPagePicker({
  currentId,
  currentTitle,
  entries,
}: {
  currentId: string;
  currentTitle: string;
  entries: PagePickerEntry[];
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="border-border bg-background text-muted-foreground hover:border-foreground/20 inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-xs transition-colors">
        <span className="font-mono uppercase tracking-[0.15em] text-[10px]">
          Previewing
        </span>
        <span className="text-foreground font-medium">{currentTitle}</span>
        <ChevronsUpDown className="size-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="min-w-[280px]">
        <DropdownMenuLabel className="text-muted-foreground text-[10px] tracking-[0.2em] uppercase">
          Preview another page
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {entries.map((entry) => (
          <DropdownMenuItem key={entry.id} asChild>
            <Link
              href={`/dashboard/pages/${entry.id}/preview`}
              className="flex items-center gap-2"
            >
              {entry.id === currentId ? (
                <Check className="text-primary size-3.5" />
              ) : (
                <span className="inline-block size-3.5" />
              )}
              <span className="flex-1 truncate">{entry.title}</span>
              <span className="text-muted-foreground font-mono text-xs">
                {entry.slug === 'home' ? '/' : `/${entry.slug}`}
              </span>
              <PageStatusPill status={entry.status} className="ml-1" />
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
