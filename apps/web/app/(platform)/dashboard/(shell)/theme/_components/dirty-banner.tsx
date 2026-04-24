'use client';

/**
 * Inline "Saving… / Saved / Failed" indicator for the theme
 * editor. Mirrors the spirit of the page builder's `DirtyBanner`
 * but for a debounced auto-save flow — no Save / Discard buttons
 * because theme edits are trivially reversible via per-variable
 * Reset.
 */

import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

import { cn } from '@modules-fm/ui/lib/utils';

export type SaveState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved' }
  | { kind: 'error'; message: string };

export function DirtyBanner({ state }: { state: SaveState }) {
  if (state.kind === 'idle') return null;

  const base =
    'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium tracking-wide';

  if (state.kind === 'saving') {
    return (
      <span
        className={cn(
          base,
          'border-primary/30 bg-primary/10 text-primary',
        )}
      >
        <Loader2 className="size-3 animate-spin" />
        Saving…
      </span>
    );
  }

  if (state.kind === 'saved') {
    return (
      <span
        className={cn(
          base,
          'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
        )}
      >
        <CheckCircle2 className="size-3" />
        Saved
      </span>
    );
  }

  return (
    <span
      title={state.message}
      className={cn(
        base,
        'border-destructive/30 bg-destructive/10 text-destructive',
      )}
    >
      <AlertCircle className="size-3" />
      Failed — {state.message}
    </span>
  );
}
