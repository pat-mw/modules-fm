import { defineBlock } from '@modules-fm/module-kit';

import { HeroEditor } from './Editor';
import { HeroRender } from './Render';
import { heroConfigSchema, type HeroConfig } from './schema';

/**
 * The one block the hero module contributes. Registered under the slug
 * `hero` on the module's `blocks` map in `../../index.ts`.
 *
 * `default` is the config inserted into `page_blocks.config` when the
 * artist drops a fresh hero on a page. `sync` stamps today's
 * `manifest.version` into `page_blocks.module_version` so the renderer
 * knows which migration chain (if any) to walk on read.
 */
export const heroBlock = defineBlock<HeroConfig>({
  slug: 'hero',
  name: 'Hero',
  schema: heroConfigSchema,
  default: {
    headline: 'Welcome',
    subtitle: '',
    align: 'center',
  },
  Render: HeroRender,
  Editor: HeroEditor,
});

export { heroConfigSchema, type HeroConfig };
