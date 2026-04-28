import { z } from 'zod';

/**
 * Config shape for the `upcoming-shows` block.
 *
 * No `.default()` / `.optional()` — `BlockDef<TConfig>` requires a
 * symmetric `ZodType<TConfig, ZodTypeDef, TConfig>` (input == output).
 * Defaults are supplied at `defineBlock.default` and the Editor
 * controls all field values directly.
 */
export const upcomingShowsConfigSchema = z.object({
  /** Section heading; empty string suppresses the heading element. */
  heading: z.string().max(120),
  /** How many shows to render. Bound at 1..20 — block-level limit. */
  limit: z.number().int().min(1).max(20),
});

export type UpcomingShowsConfig = z.infer<typeof upcomingShowsConfigSchema>;
