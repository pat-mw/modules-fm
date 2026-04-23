'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Check, Loader2 } from 'lucide-react';

import { formatRelativeTime } from '../../../(shell)/pages/_components/relative-time';
import type { SaveStatus } from './builder-types';

/**
 * Reads the current save phase and reports it in the top bar. Ticks
 * once a second while in the `saved` phase so the "Saved Xs ago"
 * counter stays live without re-dispatching the reducer.
 *
 * Copy intentionally avoids "live" or "published" — draft/publish
 * follow-up changes what `saved` means in the pipeline (draft copy vs
 * canonical), and this label needs to survive that transition.
 */
export function SaveStatusIndicator({ status }: { status: SaveStatus }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (status.phase !== 'saved') return;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [status.phase]);

  if (status.phase === 'idle') {
    return null;
  }
  if (status.phase === 'saving') {
    return (
      <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
        <Loader2 className="size-3 animate-spin" />
        Saving…
      </span>
    );
  }
  if (status.phase === 'saved') {
    return (
      <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
        <Check className="text-primary size-3" />
        Saved {formatRelativeTime(status.at)}
      </span>
    );
  }
  return (
    <span className="text-destructive inline-flex items-center gap-1.5 text-xs">
      <AlertCircle className="size-3" />
      {status.message}
    </span>
  );
}
