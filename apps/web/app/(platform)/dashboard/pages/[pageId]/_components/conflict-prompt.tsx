'use client';

import {
  DialogDrawer,
  DialogDrawerContent,
  DialogDrawerDescription,
  DialogDrawerFooter,
  DialogDrawerHeader,
  DialogDrawerTitle,
} from '@modules-fm/ui/components/dialog-drawer';
import { Button } from '@modules-fm/ui/components/button';

import { useBuilder } from './builder-context';

/**
 * Mount-time prompt shown when the local `synced.page.updatedAt` is
 * older than the server's current `updatedAt`. Means another actor
 * (likely another device) advanced the page since this tab last
 * saved. No merge — user picks one side.
 *
 * Keep: local draft stays, `synced` updates to the fresher server
 * snapshot, and `isDirty` flips to true so the dirty banner prompts
 * an explicit Save that'll overwrite the server's newer state.
 *
 * Discard: drop local draft; both `draft` and `synced` snap to the
 * incoming server snapshot.
 */
export function ConflictPrompt() {
  const { conflictPrompt, resolveConflict } = useBuilder();
  if (!conflictPrompt) return null;

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleString();
    } catch {
      return iso;
    }
  };

  return (
    <DialogDrawer
      open
      onOpenChange={(next) => {
        if (!next) resolveConflict('discard');
      }}
    >
      <DialogDrawerContent>
        <DialogDrawerHeader>
          <DialogDrawerTitle>
            This page was updated somewhere else
          </DialogDrawerTitle>
          <DialogDrawerDescription>
            Another session saved changes to this page after your local
            draft was last in sync. Pick one side — no automatic merge.
          </DialogDrawerDescription>
        </DialogDrawerHeader>
        <div className="text-muted-foreground flex flex-col gap-1 text-xs">
          <p>
            Your local draft was last synced{' '}
            <span className="font-mono">
              {formatTime(conflictPrompt.localUpdatedAt)}
            </span>
            .
          </p>
          <p>
            The server was updated{' '}
            <span className="font-mono">
              {formatTime(conflictPrompt.serverUpdatedAt)}
            </span>
            .
          </p>
        </div>
        <DialogDrawerFooter>
          <Button variant="outline" onClick={() => resolveConflict('discard')}>
            Discard local
          </Button>
          <Button onClick={() => resolveConflict('keep')}>
            Keep local (saving overwrites server)
          </Button>
        </DialogDrawerFooter>
      </DialogDrawerContent>
    </DialogDrawer>
  );
}
