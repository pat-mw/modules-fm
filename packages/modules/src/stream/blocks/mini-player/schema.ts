import { z } from 'zod';

const albumSource = z.object({
  kind: z.literal('album'),
  albumId: z.string().max(120),
});
const tracksSource = z.object({
  kind: z.literal('tracks'),
  trackIds: z.array(z.string().max(120)).max(100),
});

export const miniPlayerBlockConfigSchema = z.object({
  source: z.union([albumSource, tracksSource]),
  variant: z.enum(['default', 'ghost']),
  size: z.enum(['sm', 'default']),
  autoPlay: z.boolean(),
});

export type MiniPlayerBlockConfig = z.infer<
  typeof miniPlayerBlockConfigSchema
>;
