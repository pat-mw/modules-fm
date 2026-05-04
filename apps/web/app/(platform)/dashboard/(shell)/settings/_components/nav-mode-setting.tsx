'use client';

/**
 * `/dashboard/settings` control for the per-tenant navigation chrome
 * variant. Mirrors the optimistic shape of the sibling
 * `<DashboardThemeToggle>` — useState for the radio, useTransition
 * for the server action — but ends with a full
 * `window.location.reload()` rather than `router.refresh()`.
 *
 * Why: the chrome dispatch lives in `(shell)/layout.tsx`, a child
 * of `dashboard/layout.tsx`. `revalidatePath('/dashboard', 'layout')`
 * + `router.refresh()` cleanly invalidates the parent layout's RSC
 * (the chrome theme `<style>` tag picks up new tenant prefs that
 * way) but doesn't reliably reconcile a *component-type swap*
 * (`<DashboardSidebarChrome>` ↔ `<DashboardDockChrome>`) inside the
 * child layout. Empirically the chrome stays as-is until the user
 * hits F5. A hard reload guarantees a fresh layout tree on the
 * next paint, which is the desired behaviour anyway since the
 * whole shell visibly changes.
 */

import { useId, useState, useTransition } from 'react';

import type { NavMode } from '@modules-fm/db/schema/core';
import { Label } from '@modules-fm/ui/components/label';
import {
  RadioGroup,
  RadioGroupItem,
} from '@modules-fm/ui/components/radio-group';

import { NAV_MODES } from '../../../_lib/nav-mode';
import { commitTenantPreferences } from '../_actions';

const LABELS: Record<NavMode, { title: string; description: string }> = {
  sidebar: {
    title: 'Sidebar',
    description: 'The default. Persistent sidebar on the left, collapsible to icons.',
  },
  dock: {
    title: 'Dock',
    description: 'A floating toolbar pinned to the bottom of the viewport.',
  },
};

export function NavModeSetting({ initial }: { initial: NavMode }) {
  const [value, setValue] = useState<NavMode>(initial);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const groupId = useId();

  const onChange = (next: string) => {
    if (next === value) return;
    if (next !== 'sidebar' && next !== 'dock') return;
    const previous = value;
    setValue(next);
    setError(null);
    startTransition(async () => {
      const result = await commitTenantPreferences({
        preferences: { navMode: next },
      });
      if (!result.ok) {
        setValue(previous);
        setError(result.error);
        return;
      }
      // See file-level comment for why this is a hard reload
      // rather than `router.refresh()`.
      window.location.reload();
    });
  };

  return (
    <div className="space-y-3">
      <RadioGroup
        value={value}
        onValueChange={onChange}
        disabled={isPending}
        aria-label="Dashboard navigation mode"
      >
        {NAV_MODES.map((mode) => {
          const id = `${groupId}-${mode}`;
          // `LABELS` is keyed by every member of the `NavMode` union,
          // so this lookup is total — but `noUncheckedIndexedAccess`
          // doesn't know that. Inline the lookup to keep tsc happy.
          const { title, description } = LABELS[mode];
          return (
            <div key={mode} className="flex items-start gap-3">
              <RadioGroupItem id={id} value={mode} className="mt-1" />
              <Label htmlFor={id} className="flex flex-col items-start gap-1">
                <span className="text-sm font-medium">{title}</span>
                <span className="text-muted-foreground text-sm font-normal">
                  {description}
                </span>
              </Label>
            </div>
          );
        })}
      </RadioGroup>
      {error ? (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
