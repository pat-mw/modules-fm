'use client';

/**
 * Per-card action group for the modules gallery — Enable / Disable +
 * Manage / Unavailable, whichever fits the row's state. Reuses the
 * existing `enableModule` / `disableModule` server actions from
 * `_actions.ts`, so the redesign is a pure presentation swap and
 * doesn't change any backend behaviour.
 *
 * Two layout variants:
 *   - `overlay` (default) — absolutely positioned for the
 *     hover-expand galleries (Skiper52/53). Backdrop-blur so it
 *     reads on any underlying image.
 *   - `footer` — inline block for the carousel (Skiper48), where
 *     overlaying actions on the swiper viewport caught the swipe
 *     gesture. Render below the carousel instead.
 */

import Link from 'next/link';
import { useTransition } from 'react';
import { ChevronRight } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';
import { cn } from '@modules-fm/ui/lib/utils';

import { disableModule, enableModule } from '../_actions';
import type { ModuleRow } from './types';

export type ActionsLayout = 'overlay' | 'footer';

type ModuleCardActionsProps = {
  row: ModuleRow;
  layout?: ActionsLayout;
  className?: string;
};

export function ModuleCardActions({
  row,
  layout = 'overlay',
  className,
}: ModuleCardActionsProps) {
  const [pending, startTransition] = useTransition();

  const onEnable = () => {
    startTransition(async () => {
      await enableModule(row.slug);
    });
  };

  const onDisable = () => {
    startTransition(async () => {
      await disableModule(row.slug);
    });
  };

  const wrapperClass = cn(
    layout === 'overlay'
      ? 'absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-background/70 px-2 py-1.5 backdrop-blur-md shadow-sm'
      : 'flex items-center justify-center gap-2',
    className,
  );

  if (row.enabled) {
    return (
      <div className={wrapperClass}>
        <Button
          asChild
          size="sm"
          variant="ghost"
          className="h-7 gap-1 px-2 text-xs"
        >
          <Link href={`/dashboard/modules/${row.slug}`}>
            Manage
            <ChevronRight className="size-3" />
          </Link>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 px-2 text-xs"
          onClick={onDisable}
          disabled={pending}
        >
          Disable
        </Button>
      </div>
    );
  }

  if (row.catalogStatus === 'active') {
    return (
      <div className={wrapperClass}>
        <Button
          type="button"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={onEnable}
          disabled={pending}
        >
          Enable
        </Button>
      </div>
    );
  }

  // deprecated / hidden / missing-from-catalog → unavailable pill
  return (
    <div className={wrapperClass}>
      <span className="border-border/60 text-muted-foreground rounded-full border bg-background/80 px-2 py-1 text-xs backdrop-blur-md">
        {row.catalogStatus === 'deprecated'
          ? 'Deprecated · unavailable'
          : 'Unavailable'}
      </span>
    </div>
  );
}
