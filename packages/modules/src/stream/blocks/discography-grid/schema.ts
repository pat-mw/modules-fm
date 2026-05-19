import { z } from 'zod';

/**
 * `albumIds: 'all' | string[]` lets the artist either auto-include
 * everything (default) or hand-pick a subset. The `'all'` literal
 * stays in the persisted config so adding new albums later
 * automatically appears without re-editing the block.
 */
export const discographyGridConfigSchema = z.object({
  heading: z.string().max(120),
  albumIds: z.union([z.literal('all'), z.array(z.string().max(120)).max(50)]),
  columns: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  sort: z.enum(['newest', 'oldest', 'manual']),
});

export type DiscographyGridConfig = z.infer<
  typeof discographyGridConfigSchema
>;
