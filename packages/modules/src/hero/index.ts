import { defineModule } from '@modules-fm/module-kit';

import { heroBlock } from './blocks/hero';
import { manifest } from './manifest';

/**
 * `@modules-fm/modules/hero` — the first, minimum-viable module. One
 * block (`hero`), no oRPC router, no settings, no owned tables.
 *
 * Everything here is the standard-issue `defineModule` shape every other
 * module follows. When a second module lands (links, shows, ...), the
 * diff between it and this file is the module-specific surface:
 * `orpcRouter`, `settingsSchema`, `dashboard.Manager`, etc.
 */
const heroModule = defineModule({
  manifest,
  blocks: {
    hero: heroBlock,
  },
});

export default heroModule;
export { manifest };
