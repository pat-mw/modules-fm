import { defineBlock } from '@modules-fm/module-kit';

import { FeaturedAlbumEditor } from './Editor';
import { FeaturedAlbumRender } from './Render';
import {
  featuredAlbumConfigSchema,
  type FeaturedAlbumConfig,
} from './schema';
import { useFeaturedAlbumData } from './useData';

export const featuredAlbumBlock = defineBlock<FeaturedAlbumConfig>({
  slug: 'featured-album',
  name: 'Featured album',
  schema: featuredAlbumConfigSchema,
  default: { albumId: '', layout: 'card', showTracklist: false },
  Render: FeaturedAlbumRender,
  Editor: FeaturedAlbumEditor,
  useData: useFeaturedAlbumData,
});
