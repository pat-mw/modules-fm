'use server';

import { revalidatePath } from 'next/cache';

import type { TenantPreferences } from '@modules-fm/db/schema/core';
import { ORPCError } from '@modules-fm/orpc';
import { callerForTenant } from '@modules-fm/orpc/caller-helpers';

/**
 * Generic preferences setter for `/dashboard/settings`. Forwards a
 * partial `preferences` patch to `tenantSettings.update` (which
 * merges with the existing JSONB row). Designed to be **the only**
 * action this page needs as new preference keys are added — extend
 * `TenantPreferences` in `@modules-fm/db/schema/core` and the
 * matching Zod patch schema in
 * `packages/orpc/src/routers/tenant-settings.ts`; no new action
 * required.
 *
 * The Result shape mirrors the theme editor's `commitTheme` so any
 * future error surface in this page can read `.ok` first.
 */

export type CommitTenantPreferencesResult =
  | { ok: true; preferences: TenantPreferences }
  | { ok: false; error: string };

export async function commitTenantPreferences(input: {
  preferences: Partial<TenantPreferences>;
}): Promise<CommitTenantPreferencesResult> {
  const caller = await callerForTenant();
  try {
    const row = await caller.tenantSettings.update(input);
    // Settings page reads the row; the (shell) layout reads it too
    // for the chrome-theme emit. Revalidate both.
    revalidatePath('/dashboard/settings');
    revalidatePath('/dashboard', 'layout');
    return { ok: true, preferences: row.preferences };
  } catch (err) {
    if (err instanceof ORPCError) {
      return { ok: false, error: err.message };
    }
    if (err instanceof Error) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: 'Unknown error' };
  }
}
