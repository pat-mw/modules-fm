import { defineBlock } from '@modules-fm/module-kit';

import { UpcomingShowsEditor } from './Editor';
import { UpcomingShowsRender } from './Render';
import {
  upcomingShowsConfigSchema,
  type UpcomingShowsConfig,
} from './schema';
import { useUpcomingShowsData } from './useData';

export const upcomingShowsBlock = defineBlock<UpcomingShowsConfig>({
  slug: 'upcoming-shows',
  name: 'Upcoming shows',
  schema: upcomingShowsConfigSchema,
  default: { heading: 'Upcoming shows', limit: 5 },
  Render: UpcomingShowsRender,
  Editor: UpcomingShowsEditor,
  useData: useUpcomingShowsData,
});
