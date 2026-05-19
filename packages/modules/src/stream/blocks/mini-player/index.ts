import { defineBlock } from '@modules-fm/module-kit';

import { MiniPlayerBlockEditor } from './Editor';
import { MiniPlayerBlockRender } from './Render';
import {
  miniPlayerBlockConfigSchema,
  type MiniPlayerBlockConfig,
} from './schema';
import { useMiniPlayerBlockData } from './useData';

export const miniPlayerBlock = defineBlock<MiniPlayerBlockConfig>({
  slug: 'mini-player',
  name: 'Inline mini-player',
  schema: miniPlayerBlockConfigSchema,
  default: {
    source: { kind: 'album', albumId: '' },
    variant: 'default',
    size: 'default',
    autoPlay: false,
  },
  Render: MiniPlayerBlockRender,
  Editor: MiniPlayerBlockEditor,
  useData: useMiniPlayerBlockData,
});
