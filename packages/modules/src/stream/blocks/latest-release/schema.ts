import { z } from 'zod';

export const latestReleaseConfigSchema = z.object({
  heading: z.string().max(120),
  cta: z.enum(['open', 'play', 'both']),
});

export type LatestReleaseConfig = z.infer<typeof latestReleaseConfigSchema>;
