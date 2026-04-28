import { defineModule } from '@modules-fm/module-kit';

import { featuredShowBlock } from './blocks/featured-show';
import { upcomingShowsBlock } from './blocks/upcoming-shows';
import { ShowsManager } from './dashboard/Manager';
import { ShowsSettingsPanel } from './dashboard/Settings';
import { manifest } from './manifest';
import { settingsSchema, type ShowsSettings } from './settings';

/**
 * `@modules-fm/modules/shows` — the platform's first full-feature
 * module. Exercises every surface modules can have:
 *   - Two blocks (`upcoming-shows` list + `featured-show` pointer).
 *   - Dedicated routes mounted at `/shows` (mirrored under
 *     `apps/web/app/s/[host]/(modules)/shows/`).
 *   - oRPC router with artist CRUD + reorder + per-tenant
 *     `updateSettings` + a `public` sub-router for external callers.
 *   - Module-owned table `m_shows_shows` re-exported via
 *     `packages/modules/src/schemas.ts`.
 *   - Per-tenant settings (`timezone`, `showPastShows`,
 *     `defaultDescription`).
 *   - Dashboard `Manager` (CRUD + drag-reorder) and `Settings`
 *     (per-tenant config).
 *
 * Note: the `orpcRouter` is intentionally NOT exposed on this entry.
 * Including it would force `@modules-fm/modules/registry` consumers
 * (the page-builder palette, the dashboard shell — both client
 * components) to drag server-only imports (`postgres-js`, `next/cache`,
 * `next/headers`) into the browser bundle. The router is wired
 * separately in `packages/modules/src/routers.ts`, which is only
 * reached by the server-side appRouter composition. Same module,
 * two import boundaries — exactly the same pattern as the editor /
 * Render split inside each block.
 */
const showsModule = defineModule<ShowsSettings>({
  manifest,
  blocks: {
    'upcoming-shows': upcomingShowsBlock,
    'featured-show': featuredShowBlock,
  },
  settingsSchema,
  dashboard: {
    Manager: ShowsManager,
    Settings: ShowsSettingsPanel,
  },
});

export default showsModule;
export { manifest, settingsSchema };
export type { ShowsSettings };
