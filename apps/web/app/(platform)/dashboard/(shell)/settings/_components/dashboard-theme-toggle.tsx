'use client';

/**
 * Per-tenant opt-in for applying the tenant's saved theme to the
 * dashboard chrome. Slice B of `dashboard-theme-updates` — see
 * `scratchpads/dashboard-theme-updates/update_03.md`.
 *
 * Optimistic local state + `useTransition` + `commitTenantPreferences`
 * server action. After save, `router.refresh()` re-fetches the
 * `(shell)/layout.tsx` server data so the chrome's `<style>` tag
 * picks up the new flag immediately (no page reload).
 *
 * `showNoThemeWarning` is computed server-side from
 * `tenant.theme.vars` — it's true only when the tenant has saved
 * zero overrides AND the toggle is currently ON, in which case
 * the chrome looks identical to the platform default and the user
 * should be nudged toward `/dashboard/theme`.
 */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { Label } from '@modules-fm/ui/components/label';
import { Switch } from '@modules-fm/ui/components/switch';

import { commitTenantPreferences } from '../_actions';

export function DashboardThemeToggle({
  initial,
  showNoThemeWarning,
}: {
  initial: boolean;
  showNoThemeWarning: boolean;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const onCheckedChange = (next: boolean) => {
    setEnabled(next); // optimistic
    setError(null);
    startTransition(async () => {
      const result = await commitTenantPreferences({
        preferences: { dashboardChromeTheme: next },
      });
      if (!result.ok) {
        setEnabled(!next); // revert
        setError(result.error);
        return;
      }
      router.refresh();
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <Label htmlFor="apply-tenant-theme" className="text-sm">
            Apply tenant theme to dashboard chrome
          </Label>
          <p className="text-muted-foreground text-sm">
            Match the dashboard sidebar, header, and primary controls
            to your tenant&apos;s saved theme. Light/dark within the
            chrome follows your sidebar mode toggle.
          </p>
        </div>
        <Switch
          id="apply-tenant-theme"
          checked={enabled}
          onCheckedChange={onCheckedChange}
          disabled={isPending}
        />
      </div>
      {enabled && showNoThemeWarning ? (
        <p className="bg-muted/50 text-muted-foreground rounded-md border px-3 py-2 text-sm">
          You haven&apos;t saved any theme overrides yet — the chrome
          will look identical to the default until you{' '}
          <Link
            href="/dashboard/theme"
            className="text-foreground underline underline-offset-2"
          >
            customise your theme
          </Link>
          .
        </p>
      ) : null}
      {error ? (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
