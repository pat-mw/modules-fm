# update_07 — Commit 6: shows server + blocks + dashboard + module entry

## Goal

Land all the shows module business code: oRPC router, direct-Drizzle
query helpers, both blocks (`upcoming-shows` list + `featured-show`
pointer), dashboard Manager + Settings, and the `defineModule` entry.
Wire shows into `MODULE_REGISTRY` and `moduleRouters`. Run
`pnpm modules:sync` so the catalog gets the row + `mount-paths.ts`
regenerates to `['/shows']`.

## What changed

- **`packages/modules/src/shows/server/queries.ts`** (new) — direct-
  Drizzle helpers: `loadUpcomingShows`, `loadAllShows`, `loadPastShows`,
  `loadShowBySlug`, `loadShowById`. Pure async functions; cache
  wrapping happens at call sites (server loaders + route renderers).
- **`packages/modules/src/shows/server/orpc.ts`** (new) — full
  `showsRouter`:
  - `create` — auto-assigns `position = max(position) + 1` so new
    shows append to the artist's manual order.
  - `update` — partial-patch friendly (filters `undefined`), tenant-
    scoped, busts `:shows` + `:shows:{id}` cache tags.
  - `remove` — soft-fail-friendly delete.
  - `list` — `{ includePast?: boolean }`. Sorts `(position, startsAt)`.
  - `get` — single-row by id.
  - `reorder({ ids })` — full O(n) rebalance in a transaction.
  - `updateSettings({ settings })` — Zod-validates against the
    module's own schema, writes to `tenant_modules.settings`.
  - `public.listUpcoming` / `public.getBySlug` — visitor-facing
    via `publicTenantProcedure` (kept as a stable external API
    even though SSR uses the direct-Drizzle helpers).
- **`packages/modules/src/shows/server/loaders.ts`** (new) —
  server-only block-data loader registry for shows. `unstable_cache`-
  wrapped `loadUpcomingShowsBlockData` + `loadFeaturedShowBlockData`.
  Returns `{ rows, timezone }` / `{ show, timezone, coverStorageKey }`
  shapes consumed by the corresponding `Render` via `data` prop.
- **`packages/modules/src/server-loaders.ts`** (new) — cross-module
  registry. Single export `SERVER_BLOCK_LOADERS = { shows: ... }`.
  Server-only path; the page-builder palette must NEVER reach this
  file. Exposed via `@modules-fm/modules/server-loaders`.
- **`packages/modules/src/shows/blocks/upcoming-shows/`** (new):
  `schema.ts` (heading + 1..20 limit), pure `Render.tsx` (reads
  `data.rows` + `data.timezone`), controlled `Editor.tsx`,
  `index.ts` `defineBlock`.
- **`packages/modules/src/shows/blocks/featured-show/`** (new):
  `schema.ts` (showId, allows empty string), pure `Render.tsx`
  (reads `data.show` + `data.coverStorageKey` + `data.timezone`,
  uses `<AssetImageBare>`), `Editor.tsx` reusing `modules.shows.list`
  via `useModuleOrpc<...>()` cast, `index.ts` `defineBlock`.
- **`packages/modules/src/shows/dashboard/Manager.tsx`** (new) —
  full CRUD UI: list with drag-reorder via `@dnd-kit/sortable`,
  Create + Edit dialog with all fields including `<AssetPicker>`
  for cover image, AlertDialog delete confirm, sonner toasts.
  Auto-slugify-from-title heuristic on the create dialog.
- **`packages/modules/src/shows/dashboard/Settings.tsx`** (new) —
  per-tenant settings form. Receives `initialSettings` prop, parses
  with `settingsSchema.safeParse`, falls back to `defaultSettings`.
  Curated 7-timezone select, `<Switch>` for `showPastShows`,
  `<Textarea>` for `defaultDescription`. Save mutates against
  `modules.shows.updateSettings`.
- **`packages/modules/src/shows/index.ts`** (new) —
  `defineModule({ manifest, blocks, settingsSchema, dashboard: { Manager, Settings } })`.
  Default-exported. **Intentionally omits `orpcRouter`** — see
  decision §3 below.
- **`packages/modules/src/registry.ts`** — adds `shows: showsModule`.
- **`packages/modules/src/routers.ts`** — replaces empty
  `moduleRouters = {} as const` with
  `{ shows: showsRouter } as const`. Imports `showsRouter` directly
  from `./shows/server/orpc` so the typed router shape flows end-to-
  end into `RouterClient<AppRouter>`.
- **`packages/modules/package.json`** — exports map adds `./shows`,
  `./shows/routes`, `./server-loaders`. Adds runtime deps
  `@modules-fm/tenant`, `@orpc/server`, `sonner`. Adds `next` peer
  dep.
- **`packages/module-kit/src/types.ts`** —
  - `BlockRenderProps` widens to include optional `data?: unknown`
    so loaders can pass server-fetched payloads to pure Renders.
  - `settingsSchema` field type widens from `ZodType<TSettings>` to
    `ZodType<TSettings, ZodTypeDef, unknown>` so `.default()` /
    `.optional()` widenings on settings schemas don't break the
    symmetric-input constraint that applies to `BlockDef.schema`.
  - `ModuleDashboardSlots.Settings` widens from `ComponentType` to
    `ComponentType<{ initialSettings?: unknown }>` so the dashboard
    page can pass through tenant settings on first paint.
- **`packages/module-kit/src/procedures.ts`** — adds `CoreRouter` to
  the type re-export list so module Editors can narrow
  `useModuleOrpc<CoreRouter>()` without reaching past module-kit.
- **`packages/ui/src/components/blocks/asset-image-bare.tsx`** (new)
  — pure `<AssetImageBare storageKey alt width height>` over
  `next/image`. No `loadAsset` import; safe to use in client-bundleable
  block Renders. Heavy `<AssetImage assetId tenantId>` (which fetches
  the row server-side) stays for tenant-route renderers like
  `ShowPage`.
- **`apps/web/app/(platform)/dashboard/_components/orpc-provider.tsx`**
  — accepts `tenantId` prop, constructs a per-tenant `RPCLink` with
  `headers: { 'x-tenant-id': tenantId }`, hands the resulting
  client to `<ModuleOrpcProvider>`. Modules calling
  `tenantProcedure`-backed routes (e.g. `modules.shows.list`) now
  authenticate without each call site computing the tenant id.
  `<Toaster />` mount lives here too.
- **`apps/web/app/(platform)/dashboard/layout.tsx`** — passes
  `myTenants[0]!.tenant.id` as the `tenantId` prop to
  `<DashboardOrpcProvider>`.
- **`apps/web/app/(platform)/dashboard/(shell)/modules/[moduleSlug]/page.tsx`**
  — passes `enabledRow?.settings` as `initialSettings` to
  `<Settings />` (the Settings slot widening lands above).
- **`apps/web/lib/block-rendering/block-list-renderer.tsx`** —
  switched to async, prefetches per-block data via
  `SERVER_BLOCK_LOADERS[moduleSlug]?.[blockSlug]`, passes the result
  into the block's `Render` via `data` prop.
- **`packages/modules/src/mount-paths.ts`** (regenerated by
  `pnpm modules:sync`) — `RESERVED_MOUNT_PATHS = ['/shows']`.
- **DB catalog** (via `pnpm modules:sync`) — `modules` row for
  `shows@v1` upserted with `block_schemas` for both blocks +
  `settings_schema` snapshot.

## Decisions made (as executed)

1. **Block Renders MUST be pure (no DB / no `next/cache` imports)**.
   The page-builder palette imports `MODULE_REGISTRY` from a
   `'use client'` boundary; if a Render statically imports server-
   only modules, the bundler drags `postgres-js` (`fs`, `net`,
   `perf_hooks`, `tls`) into the client bundle and crashes. Hero
   and link-tree don't hit this because their Renders are pure
   already; shows is the first module with data-driven Renders, so
   we landed the architecture upgrade.
2. **Server-only block-data loaders live in
   `packages/modules/src/server-loaders.ts`** (subpath
   `@modules-fm/modules/server-loaders`). `BlockListRenderer`
   imports from there, NOT through `MODULE_REGISTRY`. Adding a
   loader for a new block is opt-in: block-only / pure modules don't
   need one.
3. **Shows' module-default-export omits `orpcRouter`.** Including
   it on the registry-bound module would force every consumer of
   `MODULE_REGISTRY` (palette, dashboard shell, both `'use client'`)
   to drag the server-only oRPC router (which imports
   `next/cache`, `tenantModules` schema, `unstable_cache`) into
   their bundles. The router is wired separately in
   `packages/modules/src/routers.ts`, which is reached only by the
   server-side `appRouter` composition in `@modules-fm/router`. Two
   import boundaries for the same module — same idea as the
   Render/loaders split.
4. **`<AssetImageBare>` (storageKey-only) ships alongside
   `<AssetImage>` (assetId+tenantId, fetches).** Block Renders use
   the bare variant since they can't import the heavy one without
   dragging server deps. Page-level RSCs (e.g. `ShowPage`) use the
   heavy variant — single import, fetches itself.
5. **Per-tenant client construction in the dashboard provider.**
   The singleton `apps/web/app/orpc.ts` client doesn't carry
   `x-tenant-id`, so calls to `tenantProcedure`-backed routes 400.
   The provider builds a fresh `RPCLink` with the user's primary
   tenant id stamped on every request. When a tenant-switcher
   lands, the dashboard layout swaps the prop and the link rebuilds.
6. **`updateSettings` lives on the shows router** (rather than
   the stub in core `tenantModules.updateSettings`). Each module-
   with-settings owns its own update path; the validation uses the
   module's Zod schema. Future cleanup is a separate workstream.
7. **Module versioning starts at v1**; no `runMigrations` chain
   shipped. Bump only on breaking schema changes.

## Verification (in-session, against local Supabase)

- `pnpm typecheck` — 12/12 green throughout.
- `pnpm modules:sync` — output:
  ```
  › regenerating mount-paths.ts → ✓ 1 reserved path
  › regenerating apps/web/vercel.json → ✓ 0 cron jobs
  › upserting 3 modules → hero@v1, links@v1, shows@v1 (2 blocks)
  ```
- `pnpm modules:check-mount-paths` and `check-vercel-json` — both green.
- `pnpm dev` boots clean.
- **End-to-end shows router via browser fetch** (single-tenant
  helper, `x-tenant-id` header):
  - `tenantModules.enable({ moduleSlug: 'shows' })` → `{ enabled: true }`.
  - `modules.shows.list({ includePast: true })` → `[]` initially.
  - `modules.shows.create({...})` → 200, returns row with
    `position: 1` and all fields populated.
  - `modules.shows.list` → returns the new show.
- **Dashboard `/dashboard/modules/shows`:**
  - Manager renders the show row with formatted date, drag
    handle, edit + delete buttons.
  - Settings form pre-fills with `timezone: 'UTC'`,
    `showPastShows: false` from the seeded settings.
  - Changing timezone → "Save settings" → toast "Settings saved" +
    DB confirms `tenant_modules.settings = { timezone: 'Europe/London', ... }`.
- **Page-builder palette** at `/dashboard/pages/[homeId]` lists
  four blocks across three modules: `Hero`, `Links`,
  `Upcoming shows` (Shows), `Featured show` (Shows). Confirms the
  Render/loaders split keeps client bundle clean.
- **`/dashboard/modules`** shows all three module cards with a
  "Manage" link each.
- **`/shows` route still 404s** — `apps/web/app/s/[host]/(modules)/shows/`
  files land in commit 7.

## Decisions explicitly NOT made

- Removing the orphan-asset cleanup TODO. `shows.remove` doesn't
  cascade-delete the cover asset row; documented as known
  limitation. Reference counting belongs in a v2 cross-cutting pass.
- Wiring up `runMigrations` for shows (no migrations needed at v1).
- Rich-text WYSIWYG for description. Plain `<Textarea>` accepting
  markdown; rendered via `<Markdown>` on the public page (commit 7).

## Open questions / blockers

None.

## State

complete — full module surface live except the public-route mount
files. Ready to commit and proceed to commit 7.

## For the next session

Commit 7 lands the three thin re-export route files under
`apps/web/app/s/[host]/(modules)/shows/`:
- `layout.tsx` — guard on `tenant.enabledModules.includes('shows')`,
  notFound otherwise.
- `page.tsx` — `export { ShowsIndex as default } from '@modules-fm/modules/shows/routes';`
- `[showSlug]/page.tsx` — `export { ShowPage as default } from '@modules-fm/modules/shows/routes';`

Verify `curl http://demo.localhost:3000/shows` and `/shows/<slug>`
return 200 + the expected HTML.
