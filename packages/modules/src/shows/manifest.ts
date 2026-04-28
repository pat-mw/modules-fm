import type { Manifest } from '@modules-fm/module-kit';

/**
 * The `shows` module — the platform's first full-feature module.
 *
 * Surfaces it exercises:
 *   - `blocks: ['upcoming-shows', 'featured-show']` — page-builder
 *     blocks artists drop on any page.
 *   - `routes.mountPath: '/shows'` + declarative `pages` — dedicated
 *     public routes (`/shows`, `/shows/[showSlug]`) materialised by
 *     `pnpm modules:sync`'s route codegen into thin shims under
 *     `apps/web/app/s/[host]/(modules)/shows/`. The actual route
 *     components live in `routes/{ShowsIndex,ShowPage}.tsx` and are
 *     re-exported through `routes/index.ts`. The shim tree is
 *     gitignored — see `apps/docs/content/docs/tenant-routing.mdx`.
 *   - `server.orpc: true` — declares this module ships an oRPC
 *     router (`server/orpc.ts`) merged into the app router via
 *     `packages/modules/src/routers.ts`.
 *   - `schema.prefix: 'm_shows_'` — module-owned tables. Today
 *     just `m_shows_shows`; future expansion (e.g.
 *     `m_shows_tour_dates`) follows the same prefix.
 *   - `settings: true` — per-tenant settings JSONB (timezone,
 *     show-past-shows toggle). Validated by the module's own
 *     `modules.shows.updateSettings` procedure (deferred from the
 *     core `tenantModules.updateSettings` per
 *     `mvp-surfaces/update_03.md`'s dep-boundary discussion).
 *
 * `version` starts at 1 and bumps only when a block's Zod schema
 * changes in a breaking way; `page_blocks.module_version` snapshots
 * this on insert so the runtime can walk old configs forward via
 * `runMigrations` from `@modules-fm/module-kit/versioning`.
 */
export const manifest = {
  slug: 'shows',
  version: 1,
  name: 'Shows',
  description:
    'Post upcoming gigs with dates, venue, ticket links, and a cover image. Each show gets a dedicated page.',
  category: 'events',
  capabilities: {
    blocks: ['upcoming-shows', 'featured-show'],
    routes: {
      mountPath: '/shows',
      pages: [
        {
          pattern: '',
          page: 'ShowsIndex',
          // Suspense fallback while `loadUpcomingShows` resolves; also
          // cascades to `[showSlug]` unless that pattern overrides.
          loading: 'ShowsListSkeleton',
        },
        {
          pattern: '[showSlug]',
          page: 'ShowPage',
          loading: 'ShowDetailSkeleton',
          // Client component (codegen prepends `'use client'` to the
          // generated error.tsx). Fires on thrown errors inside the
          // detail page; reset() retries the failed RSC fetch.
          error: 'ShowDetailError',
        },
      ],
    },
    server: { orpc: true },
    schema: { prefix: 'm_shows_' },
    settings: true,
  },
} as const satisfies Manifest;
