'use client';

/**
 * Segmented Light / Dark mode switcher. Drives which mode the
 * controls panel edits AND which mode the preview shows. Built
 * from the existing Button primitive (no Tabs dep in packages/ui
 * yet — a future slice can swap to shadcn Tabs when added).
 */

import { Moon, Sun } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';
import { cn } from '@modules-fm/ui/lib/utils';

export type Mode = 'light' | 'dark';

export function ModeSwitcher({
  mode,
  onChange,
  className,
}: {
  mode: Mode;
  onChange: (next: Mode) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'bg-muted inline-flex items-center rounded-md p-0.5',
        className,
      )}
      role="tablist"
      aria-label="Theme mode"
    >
      <Button
        type="button"
        variant={mode === 'light' ? 'default' : 'ghost'}
        size="sm"
        className="h-7 gap-1.5 px-3"
        onClick={() => onChange('light')}
        role="tab"
        aria-selected={mode === 'light'}
      >
        <Sun className="size-3.5" />
        Light
      </Button>
      <Button
        type="button"
        variant={mode === 'dark' ? 'default' : 'ghost'}
        size="sm"
        className="h-7 gap-1.5 px-3"
        onClick={() => onChange('dark')}
        role="tab"
        aria-selected={mode === 'dark'}
      >
        <Moon className="size-3.5" />
        Dark
      </Button>
    </div>
  );
}
