import type { ResolvedTenant } from '@modules-fm/tenant';

import { settingsSchema, defaultSettings, type StreamSettings } from '../settings';

/**
 * Pull the typed stream settings for a tenant out of the resolved
 * tenant context. `moduleSettings` on the tenant is `unknown`-typed
 * JSONB — we parse with the Zod schema so callers get the validated
 * shape (with `.default()`s applied for fields the artist hasn't set).
 *
 * If the parse fails (e.g. settings are corrupt or pre-migration),
 * fall back to the module's default settings rather than throwing —
 * a music page should still render even if the JSONB blob is malformed.
 */
export function getStreamSettings(
  tenant: Pick<ResolvedTenant, 'moduleSettings'>,
): StreamSettings {
  const raw = (tenant.moduleSettings as Record<string, unknown> | undefined)
    ?.stream;
  const parsed = settingsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : defaultSettings;
}
