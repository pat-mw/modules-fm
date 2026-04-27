'use client';

import Link from 'next/link';
import { Check, ChevronsUpDown, FileText } from 'lucide-react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@modules-fm/ui/components/dropdown-menu';
import { cn } from '@modules-fm/ui/lib/utils';

import { PageStatusPill } from '../../../(shell)/pages/_components/status-pill';
import type { PageMeta, PagePickerEntry } from './builder-types';

/**
 * Top-bar page picker — navigates between the tenant's pages without
 * returning to the list. Matches mockup 2: shows the current page's
 * title + slug inside a pill trigger; the menu lists siblings with
 * their status pills.
 */
export function PagePicker({
  current,
  entries,
}: {
  current: PageMeta;
  entries: PagePickerEntry[];
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          'border-border bg-card hover:bg-accent flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm transition-colors',
        )}
      >
        <FileText className="text-muted-foreground size-3.5" />
        <span className="max-w-[7rem] truncate font-medium sm:max-w-none">
          {current.title}
        </span>
        <span className="text-muted-foreground hidden font-mono text-xs sm:inline">
          {current.slug === 'home' ? '/' : `/${current.slug}`}
        </span>
        <ChevronsUpDown className="text-muted-foreground ml-1 size-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-[280px]">
        <DropdownMenuLabel className="text-muted-foreground text-[10px] tracking-[0.2em] uppercase">
          Switch page
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {entries.map((entry) => (
          <DropdownMenuItem key={entry.id} asChild>
            <Link
              href={`/dashboard/pages/${entry.id}`}
              className="flex items-center gap-2"
            >
              {entry.id === current.id ? (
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
