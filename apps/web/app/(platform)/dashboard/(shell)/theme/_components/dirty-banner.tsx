'use client';

/**
 * Floating "you have unsaved local changes" banner with explicit
 * Save / Discard buttons. Mirrors the page builder's `DirtyBanner`
 * exactly so the dashboard feels consistent across page-builder
 * and theme editor.
 *
 * Rendered as a `fixed inset-x-0 bottom-4 z-40` floating pill so
 * appearance never shifts the editor layout. Hidden when the draft
 * matches the last-synced canonical state.
 */

import { AlertCircle, CheckCircle2 } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';
import { cn } from '@modules-fm/ui/lib/utils';

export type SaveState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved' }
  | { kind: 'error'; message: string };

export function DirtyBanner({
  isDirty,
  state,
  onSave,
  onDiscard,
}: {
  isDirty: boolean;
  state: SaveState;
  onSave: () => void;
  onDiscard: () => void;
}) {
  // Show the floating banner whenever we have something to surface:
  //   - dirty draft (Save/Discard affordances), or
  //   - an in-flight save / fresh "Saved" flash (status feedback).
  // When idle and clean, hide entirely.
  const showSavedFlash = !isDirty && state.kind === 'saved';
  const showError = state.kind === 'error';
  const showDirty = isDirty;

  if (!showDirty && !showSavedFlash && !showError) return null;

  // Saved flash: small bottom-centre confirmation pill, no buttons.
  if (showSavedFlash) {
    return (
      <FloatingShell>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 text-xs font-medium tracking-wide',
            'text-emerald-700 dark:text-emerald-400',
          )}
        >
          <CheckCircle2 className="size-4" />
          Saved
        </span>
      </FloatingShell>
    );
  }

  // Error WITHOUT being dirty (e.g. last save failed). Surface the
  // error in the floating pill but still show buttons so the user
  // can retry.
  const isPending = state.kind === 'saving';

  return (
    <FloatingShell>
      <AlertCircle
        className={cn(
          'size-4 shrink-0',
          showError ? 'text-destructive' : 'text-primary',
        )}
      />
      <div className="flex min-w-0 flex-col">
        <p className="truncate text-sm font-medium leading-tight">
          {showDirty ? (
            <>
              <span className="hidden sm:inline">
                You have unsaved local changes.
              </span>
              <span className="sm:hidden">Unsaved changes</span>
            </>
          ) : (
            'Save failed — try again?'
          )}
        </p>
        {showError ? (
          <p className="text-destructive truncate text-xs leading-tight">
            {state.kind === 'error' ? state.message : ''}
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
    </FloatingShell>
  );
}

function FloatingShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
      <div
        role="status"
        className="border-border bg-popover text-popover-foreground pointer-events-auto flex max-w-full items-center gap-2 rounded-full border px-3 py-2 shadow-lg sm:gap-3 sm:px-4"
      >
        {children}
      </div>
    </div>
  );
}
