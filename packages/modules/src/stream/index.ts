import { defineModule } from '@modules-fm/module-kit';

import { discographyGridBlock } from './blocks/discography-grid';
import { featuredAlbumBlock } from './blocks/featured-album';
import { latestReleaseBlock } from './blocks/latest-release';
import { miniPlayerBlock } from './blocks/mini-player';
import { trackListBlock } from './blocks/track-list';
import { StreamManager } from './dashboard/Manager';
import { StreamSettingsPanel } from './dashboard/Settings';
import { manifest } from './manifest';
import { settingsSchema, type StreamSettings } from './settings';

/**
 * `@modules-fm/modules/stream` — full-feature music catalog module.
 *
 * Slice C ships the skeleton: manifest + per-tenant settings +
 * one placeholder route + an empty oRPC router. Subsequent slices
 * fill in:
 *   - Slice D — mock data behind the public oRPC procedures.
 *   - Slice E — five public blocks
 *     (`featured-album`, `latest-release`, `discography-grid`,
 *     `track-list`, `mini-player`) and the additional routes
 *     `/music/albums/[albumSlug]` + `/music/tracks/[trackSlug]`.
 *   - Slice F — real Drizzle tables (`m_stream_albums`,
 *     `m_stream_tracks`, …) and Drizzle-backed procedures.
 *   - Slices G–H — upload pipeline + dashboard Manager + Settings.
 *
 * The `orpcRouter` is intentionally NOT exported on this module
 * entry — same reason as `shows`. Including it would force every
 * client consumer of `MODULE_REGISTRY` to drag server-only imports
 * into the browser bundle. The router is wired separately in
 * `packages/modules/src/routers.ts`, only reached server-side.
 */
const streamModule = defineModule<StreamSettings>({
  manifest,
  blocks: {
    'latest-release': latestReleaseBlock,
    'featured-album': featuredAlbumBlock,
    'discography-grid': discographyGridBlock,
    'track-list': trackListBlock,
    'mini-player': miniPlayerBlock,
  },
  settingsSchema,
  dashboard: {
    Manager: StreamManager,
    Settings: StreamSettingsPanel,
  },
});

export default streamModule;
export { manifest, settingsSchema };
export type { StreamSettings };
