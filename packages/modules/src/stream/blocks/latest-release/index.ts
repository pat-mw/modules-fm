import { defineBlock } from '@modules-fm/module-kit';

import { LatestReleaseEditor } from './Editor';
import { LatestReleaseRender } from './Render';
import {
  latestReleaseConfigSchema,
  type LatestReleaseConfig,
} from './schema';
import { useLatestReleaseData } from './useData';

export const latestReleaseBlock = defineBlock<LatestReleaseConfig>({
  slug: 'latest-release',
  name: 'Latest release',
  schema: latestReleaseConfigSchema,
  default: { heading: 'Latest release', cta: 'both' },
  Render: LatestReleaseRender,
  Editor: LatestReleaseEditor,
  useData: useLatestReleaseData,
});
