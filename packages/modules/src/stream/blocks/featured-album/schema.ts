import { z } from 'zod';

export const featuredAlbumConfigSchema = z.object({
  /** ID of the album to feature. Empty string = "no album picked yet". */
  albumId: z.string().max(120),
  layout: z.enum(['hero', 'card']),
  showTracklist: z.boolean(),
});

export type FeaturedAlbumConfig = z.infer<typeof featuredAlbumConfigSchema>;
