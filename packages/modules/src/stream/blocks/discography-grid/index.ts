import { defineBlock } from '@modules-fm/module-kit';

import { DiscographyGridEditor } from './Editor';
import { DiscographyGridRender } from './Render';
import {
  discographyGridConfigSchema,
  type DiscographyGridConfig,
} from './schema';
import { useDiscographyGridData } from './useData';

export const discographyGridBlock = defineBlock<DiscographyGridConfig>({
  slug: 'discography-grid',
  name: 'Discography grid',
  schema: discographyGridConfigSchema,
  default: {
    heading: 'Discography',
    albumIds: 'all',
    columns: 3,
    sort: 'newest',
  },
  Render: DiscographyGridRender,
  Editor: DiscographyGridEditor,
  useData: useDiscographyGridData,
});
