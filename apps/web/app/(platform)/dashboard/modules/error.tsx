'use client';

import Link from 'next/link';
import { AlertTriangle, ArrowLeft } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';

/**
 * Segment error boundary for `/dashboard/modules` and
 * `/dashboard/modules/[moduleSlug]`.
 *
 * Keeps the dashboard sidebar chrome (rendered by the parent layout)
 * while replacing the page content with a recoverable error card. The
 * root `app/error.tsx` is a fallback for everything outside this
 * segment; Next picks the closest ancestor boundary.
 *
 * Common trigger: `tenantModules.enable` rejecting a deprecated
 * catalog status — without this, the BAD_REQUEST bubbled up to a
 * plain 500 page and crashed the navigation.
 */
export default function ModulesError({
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
      : 'Something went wrong completing that action.';

  return (
    <div className="mx-auto max-w-2xl space-y-4 px-8 py-10">
      <Link
        href="/dashboard/modules"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs"
      >
        <ArrowLeft className="size-3" />
        All modules
      </Link>

      <section className="border-destructive/40 bg-destructive/5 space-y-4 rounded-lg border p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="text-destructive mt-0.5 size-5 shrink-0" />
          <div className="space-y-1">
            <h2 className="font-medium">Couldn&apos;t complete that</h2>
            <p className="text-muted-foreground text-sm">{display}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={reset}>
            Try again
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link href="/dashboard/modules">Back to modules</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
