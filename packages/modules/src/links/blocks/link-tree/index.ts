import { defineBlock } from '@modules-fm/module-kit';

import { LinkTreeEditor } from './Editor';
import { LinkTreeRender } from './Render';
import { linkTreeConfigSchema, type LinkTreeConfig } from './schema';

/**
 * The `link-tree` block: an ordered stack of label/URL pairs.
 *
 * `default` is the config inserted into `page_blocks.config` when the
 * artist drops a fresh link-tree on a page — empty heading + empty
 * items. The Editor's add-button is the primary way to grow the list.
 *
 * Registered under the slug `link-tree` on the module's `blocks` map
 * in `../../index.ts`. Kebab-case is intentional — matches the doc
 * spec and pairs neatly with future multi-word blocks like
 * `featured-show`.
 */
export const linkTreeBlock = defineBlock<LinkTreeConfig>({
  slug: 'link-tree',
  name: 'Links',
  schema: linkTreeConfigSchema,
  default: {
    heading: '',
    items: [],
  },
  Render: LinkTreeRender,
  Editor: LinkTreeEditor,
});

export { linkTreeConfigSchema, type LinkTreeConfig };
