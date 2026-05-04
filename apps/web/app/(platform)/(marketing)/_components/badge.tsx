import * as React from 'react';

import { cn } from '@modules-fm/ui/lib/utils';

/**
 * Marketing-only Badge fork. Adds `accent` and `yellow` variants on top
 * of the shadcn defaults. The actual visual treatment lives in
 * marketing.css under `.marketing-root [data-slot='badge']` selectors —
 * this file only exists so we can pass `variant="accent"` / `"yellow"`
 * with a TypeScript-safe API. The shared @modules-fm/ui Badge is left
 * untouched because it's used by the dashboard and modules.
 */

export type MarketingBadgeVariant = 'default' | 'accent' | 'yellow' | 'outline';

export function Badge({
  className,
  variant = 'default',
  ...props
}: React.ComponentProps<'span'> & { variant?: MarketingBadgeVariant }) {
  return (
    <span
      data-slot="badge"
      data-variant={variant}
      className={cn('mfm-badge', className)}
      {...props}
    />
  );
}
