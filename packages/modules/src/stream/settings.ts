import { z } from 'zod';

/**
 * Per-tenant settings schema for the `stream` module.
 *
 * Stored in `tenant_modules.settings` JSONB. Read by:
 *   - Public route renderers under `/music/*` to honour
 *     `defaultVisibility` (e.g. show only published albums).
 *   - The dashboard `Settings` UI (slice H) — for editing.
 *   - The upload flow (slice G) for `defaultVisibility` defaults
 *     on newly uploaded tracks.
 *
 * Fields are `.default()`'d so a tenant who just enabled the
 * module gets a working state without configuring anything.
 * Validation runs at write-time in `modules.stream.updateSettings`
 * (see `server/orpc.ts`).
 */
export const settingsSchema = z.object({
  /**
   * Default visibility applied to newly uploaded tracks/albums.
   * Slice F lands the underlying enum on the row; slice H wires
   * this default into the upload flow.
   */
  defaultVisibility: z
    .enum(['public', 'unlisted', 'draft'])
    .default('draft'),

  /**
   * Whether visitors can download the original audio file from a
   * track page. When false, only streaming URLs are exposed.
   */
  allowDownloads: z.boolean().default(false),

  /**
   * Optional credit line displayed at the bottom of `/music`
   * (e.g. "© 2026 Artist Name. All rights reserved.").
   */
  footerCredit: z.string().max(200).optional(),

  /**
   * When `true`, the `<StreamWindow>` paints a cover-tinted gradient
   * + radial accent glow behind the music routes (the dramatic look
   * from the design reference). When `false` (default), the window
   * uses the plain tenant `--background` token — fully theme-driven,
   * no per-album accent surface treatment. Artists can opt in from
   * the dashboard Settings panel if they want the accent-tinted look.
   */
  accentTint: z.boolean().default(false),
});

export type StreamSettings = z.infer<typeof settingsSchema>;

/**
 * Initial state seeded into `tenant_modules.settings` at enable time.
 */
export const defaultSettings: StreamSettings = {
  defaultVisibility: 'draft',
  allowDownloads: false,
  accentTint: false,
};
