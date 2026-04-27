import { z } from 'zod';

/**
 * Per-tenant settings schema for the `shows` module.
 *
 * Stored in `tenant_modules.settings` JSONB. Read in two places:
 *   - Public route renderers (`ShowsIndex`, `ShowPage`) read
 *     `tenant.moduleSettings.shows.timezone` to format dates in the
 *     artist's intended timezone.
 *   - Manager / Settings dashboard surfaces read the same shape.
 *
 * `.default()` / `.optional()` are correct here — settings flow
 * through `defineModule.settingsSchema` whose `ZodType<TSettings>`
 * has no symmetric-input constraint (unlike `BlockDef`). Validation
 * runs server-side at write time (`modules.shows.updateSettings`),
 * so missing keys land defaults.
 */
export const settingsSchema = z.object({
  /** IANA timezone name. Used by `formatShowDate` for date display. */
  timezone: z.string().min(1).default('UTC'),

  /**
   * If `true`, the public `/shows` listing includes past shows. The
   * `featured-show` block ignores this — it always renders the
   * picked show whether past or upcoming, by design.
   */
  showPastShows: z.boolean().default(false),

  /**
   * Optional default markdown that pre-populates the `description`
   * field when the artist creates a new show. Empty / absent means
   * the description starts blank.
   */
  defaultDescription: z.string().max(2000).optional(),
});

export type ShowsSettings = z.infer<typeof settingsSchema>;

/**
 * Initial state for a tenant that just enabled the module. Stored on
 * the `tenant_modules.settings` row at enable time. Hand-shaped so
 * Manager + Settings always have a value to render against, even
 * when the JSONB is the empty default `{}`.
 */
export const defaultSettings: ShowsSettings = {
  timezone: 'UTC',
  showPastShows: false,
};
