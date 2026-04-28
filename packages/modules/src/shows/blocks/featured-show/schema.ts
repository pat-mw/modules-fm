import { z } from 'zod';

/**
 * Pointer-shaped config: just a `showId`. Empty string is the
 * unconfigured initial state — Render falls back to a placeholder
 * when this is empty rather than throwing.
 *
 * NOT `.uuid()` — that'd reject the empty default. Soft validation
 * defers strict checking to Render's `loadShowById` lookup, which
 * gracefully returns null for any non-uuid input.
 */
export const featuredShowConfigSchema = z.object({
  showId: z.string(),
});

export type FeaturedShowConfig = z.infer<typeof featuredShowConfigSchema>;
