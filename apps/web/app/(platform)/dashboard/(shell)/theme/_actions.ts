'use server';

import { revalidatePath } from 'next/cache';

import { ORPCError } from '@modules-fm/orpc';
import { callerForTenant } from '@modules-fm/orpc/caller-helpers';
import type { ThemeUpdateInput } from '@modules-fm/tenant/theme';

/**
 * Server action for the theme editor. Thin wrapper around
 * `tenants.updateTheme` — the oRPC procedure owns validation
 * (Zod), cache busting (`bustTenantCaches`), and the DB write;
 * the action translates the Result shape the client UI expects
 * and revalidates the editor page.
 *
 * Returns the persisted theme on success so the caller can sync
 * its local-first draft (`themeDraftCollection`) to the
 * server-canonical state in one round-trip.
 */

export type CommitThemeResult =
  | {
      ok: true;
      theme: {
        vars: { light: Record<string, string>; dark: Record<string, string> };
        defaultMode: 'light' | 'dark';
      };
    }
  | { ok: false; error: string };

export async function commitTheme(
  input: ThemeUpdateInput,
): Promise<CommitThemeResult> {
  const caller = await callerForTenant();
  try {
    const result = await caller.tenants.updateTheme(input);
    revalidatePath('/dashboard/theme');
    // The oRPC procedure returns the persisted theme. Coerce the
    // optional schemes into present-but-possibly-empty maps so the
    // client can blanket-replace its `synced` snapshot without
    // worrying about undefined branches.
    return {
      ok: true,
      theme: {
        vars: {
          light: result.theme.vars.light ?? {},
          dark: result.theme.vars.dark ?? {},
        },
        defaultMode: result.theme.defaultMode,
      },
    };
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
