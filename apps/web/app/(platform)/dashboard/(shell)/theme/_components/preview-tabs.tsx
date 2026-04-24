'use client';

/**
 * Preview-surface selector. "Live site" (iframe) default,
 * "Components" (scoped shadcn primitives) as a secondary tab.
 *
 * Built from Button primitives — shadcn Tabs isn't in
 * `packages/ui` yet. Same pattern the mode switcher uses.
 */

import { Layers, Monitor } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';
import { cn } from '@modules-fm/ui/lib/utils';

export type PreviewTab = 'live' | 'components';

export function PreviewTabs({
  tab,
  onChange,
  className,
}: {
  tab: PreviewTab;
  onChange: (next: PreviewTab) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'bg-muted inline-flex items-center rounded-md p-0.5',
        className,
      )}
      role="tablist"
      aria-label="Preview surface"
    >
      <Button
        type="button"
        variant={tab === 'live' ? 'default' : 'ghost'}
        size="sm"
        className="h-7 gap-1.5 px-3"
        onClick={() => onChange('live')}
        role="tab"
        aria-selected={tab === 'live'}
      >
        <Monitor className="size-3.5" />
        Live site
      </Button>
      <Button
        type="button"
        variant={tab === 'components' ? 'default' : 'ghost'}
        size="sm"
        className="h-7 gap-1.5 px-3"
        onClick={() => onChange('components')}
        role="tab"
        aria-selected={tab === 'components'}
      >
        <Layers className="size-3.5" />
        Components
      </Button>
    </div>
  );
}
