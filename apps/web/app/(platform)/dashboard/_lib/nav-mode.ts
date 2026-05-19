/**
 * Canonical list of dashboard nav-mode values + a tiny parser.
 * The union itself lives in `@modules-fm/db/schema/core` (`NavMode`)
 * so the DB JSONB shape and the chrome dispatcher share one source
 * of truth.
 *
 * Adding a future mode is two edits: append the literal here AND in
 * `TenantPreferences.NavMode`, then add a branch in the dispatcher
 * in `(shell)/layout.tsx`.
 */

import type { NavMode } from '@modules-fm/db/schema/core';

export const NAV_MODES = ['sidebar', 'dock'] as const satisfies readonly NavMode[];

export const DEFAULT_NAV_MODE: NavMode = 'sidebar';

export function parseNavMode(raw: string | null | undefined): NavMode {
  return (NAV_MODES as readonly string[]).includes(raw ?? '')
    ? (raw as NavMode)
    : DEFAULT_NAV_MODE;
}

export type { NavMode };
