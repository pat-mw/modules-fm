import { defineModule } from '@modules-fm/module-kit';

import { linkTreeBlock } from './blocks/link-tree';
import { manifest } from './manifest';

/**
 * `@modules-fm/modules/links` — the second block-only module. Single
 * `link-tree` block with an array-shaped config and drag-to-reorder
 * editor, no oRPC router, no settings, no owned tables.
 *
 * Shape and file layout mirror `../hero/index.ts`. Differences from
 * hero (array config, drag-reorder, per-item validity filtering on
 * render) live inside the block files, not this entry.
 */
const linksModule = defineModule({
  manifest,
  blocks: {
    'link-tree': linkTreeBlock,
  },
});

export default linksModule;
export { manifest };
