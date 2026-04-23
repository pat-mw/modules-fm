'use client';

import { AlertTriangle } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';

/**
 * Root error boundary.
 *
 * Catches runtime errors anywhere in the app tree — server-action
 * throws (e.g. `tenantModules.enable` rejecting a deprecated catalog
 * status), unexpected render errors in RSCs, etc. Without this Next
 * falls back to its default 500 page, which crashes the user's
 * session and loses in-page state.
 *
 * Shows the thrown message when dev mode preserves it; in prod
 * Next strips unhandled server-action errors to a digest-only
 * surface, so fall back to a generic string there.
 *
 * Segments with chrome worth preserving during an error (e.g.
 * `/dashboard` sidebar) can add their own `error.tsx` — Next picks
 * the closest ancestor boundary.
 */
export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const message = error.message?.trim();
  const display =
    message && !message.startsWith('An error occurred')
      ? message
      : 'Something went wrong. The error has been logged.';

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <section className="border-destructive/40 bg-destructive/5 w-full max-w-lg space-y-4 rounded-lg border p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="text-destructive mt-0.5 size-5 shrink-0" />
          <div className="space-y-1">
            <h2 className="font-medium">Something went wrong</h2>
            <p className="text-muted-foreground text-sm">{display}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={reset}>
            Try again
          </Button>
          <Button size="sm" variant="ghost" onClick={() => window.history.back()}>
            Go back
          </Button>
        </div>
      </section>
    </div>
  );
}
