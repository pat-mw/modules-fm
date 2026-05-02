import { z } from 'zod';

export const trackListConfigSchema = z.object({
  heading: z.string().max(120),
  trackIds: z.array(z.string().max(120)).max(100),
  /** Visual treatment of the left media slot. */
  media: z.enum(['cover', 'index']),
});

export type TrackListConfig = z.infer<typeof trackListConfigSchema>;
