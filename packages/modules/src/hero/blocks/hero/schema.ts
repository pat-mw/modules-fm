import { z } from 'zod';

/**
 * Config shape for the hero block.
 *
 * Kept deliberately small for v1: headline, subtitle, alignment. Expansion
 * (background images, CTAs, accent color) belongs in a v2 migration so
 * existing tenants' blocks round-trip through `runMigrations` instead of
 * silently picking up new fields with no defaults.
 *
 * All three fields are required in the stored shape — `BlockDef.default`
 * (in `./index.ts`) supplies initial values when the artist drops a fresh
 * block on a page. Deliberately not using Zod `.default(...)` because
 * that widens the schema's *input* type to include `undefined`, which in
 * turn breaks `BlockDef<HeroConfig>`'s symmetric
 * `ZodType<HeroConfig, ZodTypeDef, HeroConfig>` constraint. The shape on
 * disk is always fully-specified; the "default" concept lives on the
 * block, not the schema.
 *
 * `align` is a Zod enum so the Editor can render a typed radio group
 * without a parallel list of option literals.
 */
export const heroConfigSchema = z.object({
  headline: z.string().min(1).max(120),
  subtitle: z.string().max(240),
  align: z.enum(['start', 'center', 'end']),
});

export type HeroConfig = z.infer<typeof heroConfigSchema>;
