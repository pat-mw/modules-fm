# update_06 — Commit 5: shows schema + migration

## Goal

Land the scaffolding files for the shows module (manifest, schema,
settings) and the `m_shows_shows` Drizzle table. After this commit
the database has the table, the schema barrel knows about it, and
the next commit (server / blocks / routes / dashboard) can build
business code on top.

## What changed

- **`packages/modules/src/shows/manifest.ts`** (new) — `Manifest as
  const satisfies Manifest`. Declares slug `shows`, version 1,
  category `events`, and the full capability set (blocks × 2,
  routes mountPath `/shows`, server.orpc, schema prefix
  `m_shows_`, settings).
- **`packages/modules/src/shows/schema.ts`** (new) — Drizzle
  `m_shows_shows` table (15 cols), composite-index strategy for
  artist-override + chronological sort:
  `(tenantId, slug)` UNIQUE + `(tenantId, position, startsAt)`.
  `position INT NOT NULL DEFAULT 0` for drag-reorder.
- **`packages/modules/src/shows/settings.ts`** (new) — Zod
  `settingsSchema` (timezone default `'UTC'`, showPastShows default
  `false`, optional `defaultDescription`) and `defaultSettings` const.
  `.default()` is correct here — settings flow through
  `ModuleExport.settingsSchema`'s `ZodType<TSettings>` (no symmetric
  input constraint, validation runs server-side at write time).
- **`packages/modules/src/schemas.ts`** — replaced the empty
  `export {}` with `export { shows } from './shows/schema';` so
  drizzle-kit's migration generator picks up module tables.
- **`packages/db/drizzle.config.ts`** — switched `schema` from a
  single path to a multi-path array:
  `['./src/schema/index.ts', '../modules/src/schemas.ts']`. Avoids
  the `db → modules` package cycle that a runtime `import` would
  require.
- **`packages/db/src/schema/index.ts`** — comment block rewritten to
  reflect the new multi-path drizzle config; barrel intentionally
  does NOT re-export module schemas (would close a `db → modules`
  cycle with `modules → db` already in place).
- **`packages/db/drizzle/0003_icy_rictor.sql`** (generated) — created
  by `pnpm db:generate` to materialise `m_shows_shows`. Standard
  shape: PK, FK + cascade, UNIQUE + composite indexes.
- **`packages/db/drizzle/meta/_journal.json`** + corresponding
  snapshot — updated by `db:generate`.
- **`packages/modules/package.json`** — exports map adds
  `./shows/schema` subpath. The `./shows` and `./shows/routes`
  subpaths intentionally NOT added yet — those files land in
  commit 6 (`./shows`) and commit 7 (`./shows/routes`).

## Decisions made (as executed)

1. **drizzle-kit reads schema from multiple file paths**, not via
   a runtime barrel import. `db/src/schema/index.ts` re-exporting
   from `@modules-fm/modules/schemas` would require `db → modules`
   which closes a cycle (`modules → db` already exists). The
   multi-path config in `drizzle.config.ts` reads filesystem paths
   directly — no Node module resolution, no cycle. Side effect:
   `db.query.shows` typed surface isn't available; module code
   imports `shows` directly from its own `schema.ts`, which is the
   cleaner pattern anyway.
2. **`position INT NOT NULL DEFAULT 0`** for drag-reorder. Default 0
   means without artist intervention shows still order chronologically
   (composite index sorts `position ASC, starts_at ASC` so all-0
   positions degrade to the time order). Reorder procedure
   (commit 6) updates positions sequentially `1, 2, 3, …` on every
   drag — full O(n) rebalance, fine for ~10s of shows per artist.
3. **`coverAssetId` is a plain `uuid` column, not an FK to assets.**
   Cascade-on-delete from the assets table to show rows would mean
   deleting an asset silently nulls cover columns across multiple
   modules — too magic. Modules handle reference cleanup themselves
   on `delete` (best-effort, accepted v1 limitation). FK
   reference-counting is a v2 cross-cutting concern.
4. **Schema barrel comment makes the cycle decision explicit** so
   future-me (or another agent) doesn't try to "fix" the missing
   re-export. The comment names the cycle and points at the
   multi-path config as the intentional alternative.

## Verification (in-session)

- `pnpm db:generate` — picked up the new table cleanly. Generated
  `0003_icy_rictor.sql` (drizzle's auto-naming) with PK, FK, UNIQUE
  + composite index per `schema.ts`.
- `pnpm db:migrate` — applied. `__drizzle_migrations` NOTICE is
  expected (table existed from earlier runs).
- `docker exec supabase_db_modules-fm psql -c "\d m_shows_shows"` →
  15 columns, FK to tenants ON DELETE CASCADE, two indexes
  (`m_shows_shows_pkey`, `m_shows_shows_tenant_order_idx`,
  `m_shows_shows_tenant_slug_idx` UNIQUE).
- `pnpm typecheck` — 12/12 green.
- `pnpm modules:check-mount-paths` and `check-vercel-json` — both
  green (`mount-paths.ts` regenerates in commit 6 once `shows` is
  in `MODULE_REGISTRY` — at that point the file changes from `[]`
  to `['/shows']` and the drift check enforces it).

## Decisions explicitly NOT made

- Auto-generated module-version migrations (`runMigrations`).
  Schema is at v1; no v2 migration needed yet.
- Adding `./shows` and `./shows/routes` to the package exports map.
  Those files don't exist yet; adding the export entries pre-
  emptively would let consumers see resolution errors. Lands with
  the file in commit 6 / commit 7.
- Wiring shows into `MODULE_REGISTRY`. That's commit 6 — same
  commit that lands `index.ts`'s `defineModule` call so registry
  + entry land together.

## Open questions / blockers

None.

## State

complete — table live in DB, scaffolding files present, ready for
business code in commit 6.

## For the next session

Commit 6 is the largest single commit in this PR. It lands:
1. `packages/modules/src/shows/server/orpc.ts` — full router
   (CRUD, reorder, updateSettings, public.{listUpcoming,getBySlug}).
2. `packages/modules/src/shows/server/queries.ts` — direct-Drizzle
   helpers used by route renderers + block Renders.
3. Both blocks (`upcoming-shows` + `featured-show`) — schema,
   Render, Editor, defineBlock.
4. Route renderers (`ShowsIndex`, `ShowPage`) + barrel.
5. Dashboard surfaces (`Manager`, `Settings`).
6. `defineModule` entry at `index.ts`; wire `MODULE_REGISTRY`,
   `moduleRouters`, package exports, and run `pnpm modules:sync`.
7. Widen `ModuleDashboardSlots.Settings` to take `initialSettings`
   prop in `module-kit/types.ts`; pass through from the dashboard
   module-detail page.

Verification before moving to commit 7: each of the new oRPC
procedures should fetch / mutate against the live `m_shows_shows`
table, and the page-builder palette should show the two new blocks.
