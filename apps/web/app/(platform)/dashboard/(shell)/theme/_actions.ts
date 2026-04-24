'use server';

import { revalidatePath } from 'next/cache';

import { ORPCError } from '@modules-fm/orpc';
import { callerForTenant } from '@modules-fm/orpc/caller-helpers';
import type { ThemeUpdateInput } from '@modules-fm/tenant/theme';

/**
 * Server action for the theme editor. Thin wrapper around
 * `tenants.updateTheme` — the oRPC procedure owns validation
 * (Zod), cache busting (`bustTenantCaches`), and the DB write;
 * the action just translates the Result shape the client UI
 * expects and revalidates the editor page.
 */

export type UpdateThemeResult =
  | { ok: true }
  | { ok: false; error: string };

export async function updateTheme(
  input: ThemeUpdateInput,
): Promise<UpdateThemeResult> {
  const caller = await callerForTenant();
  try {
    await caller.tenants.updateTheme(input);
    revalidatePath('/dashboard/theme');
    return { ok: true };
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
