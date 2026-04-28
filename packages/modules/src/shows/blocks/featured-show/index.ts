import { defineBlock } from '@modules-fm/module-kit';

import { FeaturedShowEditor } from './Editor';
import { FeaturedShowRender } from './Render';
import {
  featuredShowConfigSchema,
  type FeaturedShowConfig,
} from './schema';
import { useFeaturedShowData } from './useData';

export const featuredShowBlock = defineBlock<FeaturedShowConfig>({
  slug: 'featured-show',
  name: 'Featured show',
  schema: featuredShowConfigSchema,
  default: { showId: '' },
  Render: FeaturedShowRender,
  Editor: FeaturedShowEditor,
  useData: useFeaturedShowData,
});
