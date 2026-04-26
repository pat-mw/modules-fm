'use client';

import { useTransition } from 'react';
import { AlertCircle } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';

import { useBuilder } from './builder-context';

/**
 * Surfaces the `isDirty` flag with Save / Discard affordances.
 *
 * Rendered as a **fixed-position floating pill** at the bottom-centre
 * of the viewport so its appearance never shifts the canvas / top-bar
 * layout. Hidden when the draft matches the last-synced canonical
 * state. Primary path to flush local-only edits to the server — the
 * top-bar primary action ("Publish" / "Update live") calls the same
 * `saveDraft()` under the hood.
 */
export function DirtyBanner() {
  const { state, saveDraft, discardDraft } = useBuilder();
  const [isPending, startTransition] = useTransition();

  if (!state.isDirty) return null;

  const onSave = () => {
    startTransition(async () => {
      await saveDraft();
    });
  };

  const onDiscard = () => {
    if (
      !window.confirm(
        'Discard all unsaved changes on this page? This cannot be undone.',
      )
    ) {
      return;
    }
    discardDraft();
  };

  const isError = state.saveStatus.phase === 'error';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-4 md:bottom-4">
      <div
        role="status"
        className="border-border bg-popover text-popover-foreground pointer-events-auto flex max-w-full items-center gap-2 rounded-full border px-3 py-2 shadow-lg sm:gap-3 sm:px-4"
      >
        <AlertCircle className="text-primary size-4 shrink-0" />
        <div className="flex min-w-0 flex-col">
          <p className="truncate text-sm font-medium leading-tight">
            <span className="hidden sm:inline">
              You have unsaved local changes.
            </span>
            <span className="sm:hidden">Unsaved changes</span>
          </p>
          {isError ? (
            <p className="text-destructive truncate text-xs leading-tight">
              {state.saveStatus.phase === 'error'
                ? state.saveStatus.message
                : ''}
            </p>
          ) : (
            <p className="text-muted-foreground hidden text-xs leading-tight sm:block">
              Edits stay on this device until you save.
            </p>
          )}
        </div>
        <Button
          size="sm"
          variant="ghost"
          onClick={onDiscard}
          disabled={isPending}
        >
          Discard
        </Button>
        <Button size="sm" onClick={onSave} disabled={isPending}>
          {isPending ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </div>
  );
}
