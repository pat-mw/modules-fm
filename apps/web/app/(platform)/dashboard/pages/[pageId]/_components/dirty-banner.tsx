'use client';

import { useTransition } from 'react';
import { AlertCircle } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';

import { useBuilder } from './builder-context';

/**
 * Surfaces the `isDirty` flag with Save / Discard affordances. Lives
 * above the canvas, hidden when the draft matches the last-synced
 * canonical state. This is the primary path to flush local-only edits
 * to the server — the top-bar primary action ("Publish" /
 * "Update live") calls the same `saveDraft()` under the hood.
 *
 * Intentionally non-sticky — scrolls with the canvas, because the
 * canvas itself scrolls and the banner loses context if it floats.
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
    <div
      role="status"
      className="border-border/60 bg-accent/40 flex shrink-0 items-center gap-3 border-b px-4 py-2"
    >
      <AlertCircle className="text-primary size-4 shrink-0" />
      <div className="flex flex-1 flex-col">
        <p className="text-sm font-medium">
          You have unsaved local changes.
        </p>
        {isError ? (
          <p className="text-destructive text-xs">
            {state.saveStatus.phase === 'error'
              ? state.saveStatus.message
              : ''}
          </p>
        ) : (
          <p className="text-muted-foreground text-xs">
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
  );
}
