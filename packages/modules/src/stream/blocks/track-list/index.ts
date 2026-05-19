import { defineBlock } from '@modules-fm/module-kit';

import { TrackListEditor } from './Editor';
import { TrackListRender } from './Render';
import { trackListConfigSchema, type TrackListConfig } from './schema';
import { useTrackListData } from './useData';

export const trackListBlock = defineBlock<TrackListConfig>({
  slug: 'track-list',
  name: 'Track list',
  schema: trackListConfigSchema,
  default: { heading: 'Tracks', trackIds: [], media: 'cover' },
  Render: TrackListRender,
  Editor: TrackListEditor,
  useData: useTrackListData,
});
