# update_01 — `shows-module` workstream kickoff

## Goal

Build the `shows` module — the first full-feature module that exercises
every surface modules can have: blocks + dedicated routes + oRPC server
procedures + module-owned DB table + per-tenant settings + dashboard
Manager + Settings UI. Sets the blueprint for every future full-feature
module (`tickets`, `store`, `fan-club`, …).

This update is the **workstream kickoff**. It captures the plan; later
updates record execution. The supersedes `mvp-surfaces/update_01.md`'s
Slice G — once this lands, drop a one-liner in the mvp-surfaces table
pointing here.

## Entry state

- Branch `shows-module/full-feature` cut off `origin/main` at `0b38201`
  (PR #62 merged most-recent — mobile optimisation slice 08).
- Local Supabase stack running (`supabase status` → ports 54321–54324).
- `.env.local` flipped from production back to local Supabase pointers
  before any work started (production lines kept commented as backups).

Today's relevant code state:
- Two block-only modules in `packages/modules/src/`: `hero`, `links`.
- `packages/orpc/src/server/handler.ts:22` instantiates
  `RPCHandler(coreRouter)` — moduleRouters NOT included.
- `packages/orpc/src/client/server.ts:41` uses `createRouterClient(coreRouter, ...)`
  — same.
- `packages/modules/src/routers.ts` exports an empty
  `moduleRouters = {} as const`.
- `packages/orpc/src/routers/tenantModules.ts:169-180` `updateSettings`
  throws `notImplemented` (deferred per `mvp-surfaces/update_03.md`
  to "the first slice that ships a module with a `settingsSchema`" —
  that's this slice).
- `packages/orpc/src/routers/assets.ts:35-60` — `signUpload`,
  `register`, `delete` all throw `notImplemented` (deferred until
  Storage integration is needed — that's now).
- `packages/module-kit/src/editor-context.tsx` — provider typed against
  `RouterClient<CoreRouter>`, mounted at the page-builder inspector
  only.
- `packages/db/src/schema/index.ts` — barrel; only re-exports `./core`,
  no module schemas yet.
- `packages/modules/src/schemas.ts` — empty `export {}`.
- `apps/web/server/` — directory does NOT exist yet.

## Slice plan (single PR, eight commits)

Per the approved plan at
`/Users/patmw/.claude/plans/read-the-docs-carefully-reflective-starfish.md`:

| # | Commit | What it lands |
|---|--------|---------------|
| 1 | **Wiring foundation** | `apps/web/server/app-router.ts`; `createRequestHandler` + `createRouterServerCaller` factories on `@modules-fm/orpc/server` + `/client/server`; `apps/web/app/api/orpc/[[...orpc]]/route.ts` switches to factory; `apps/web/app/orpc.ts` types as `RouterClient<AppRouter>`. Runtime no-op while `moduleRouters = {}`. |
| 2 | **Provider unification** | Rename `editor-context.tsx` → `orpc-context.tsx`; rename exports + hook (`useEditorOrpc` → `useModuleOrpc`); mount the provider once in `apps/web/app/(platform)/dashboard/layout.tsx`; remove the inspector's local wrap; update link-tree Editor's import. |
| 3 | **Shared infra** | New `packages/ui/src/components/markdown.tsx` (react-markdown + remark-gfm + rehype-sanitize); new `packages/ui/src/lib/format.ts` (`formatShowDate(date, { timezone, locale })`). Deps added to `packages/ui/package.json`. |
| 4 | **Asset pipeline** | Hand-authored Drizzle migration creating `tenant-assets` Storage bucket + RLS; `packages/db/src/storage.ts` (admin client + `getAssetPublicUrl` + `loadAsset`); real `assets.signUpload` / `register` / `delete` in `packages/orpc/src/routers/assets.ts`; new UI primitives `<AssetPicker>` + `<AssetImage>`; `apps/web/next.config.ts` `images.remotePatterns`. |
| 5 | **Shows schema** | `manifest.ts`, `schema.ts` (with `position` col), `settings.ts`; `packages/modules/src/schemas.ts` re-exports shows; `packages/db/src/schema/index.ts` re-exports the schemas barrel. `pnpm db:generate && pnpm db:migrate`. |
| 6 | **Shows server + blocks + dashboard** | `server/orpc.ts` (CRUD + reorder + updateSettings + public); `server/queries.ts` (loadUpcomingShows etc.); blocks `upcoming-shows` + `featured-show`; routes `ShowsIndex` + `ShowPage`; dashboard `Manager` + `Settings`; `index.ts` defineModule; wire `moduleRouters = { shows }`; package.json subpath exports; `MODULE_REGISTRY` adds shows. `pnpm modules:sync`. |
| 7 | **Public routes** | Three thin re-export files under `apps/web/app/s/[host]/(modules)/shows/` (layout + page + [showSlug]/page). |
| 8 | **Seed + verification** | Extend `packages/db/src/seed.ts` to enable shows + insert 3 demo shows; run end-to-end verification per the plan's §Verification. |

## Ground rules carried forward from `mvp-surfaces/`

- **Tenant isolation is non-negotiable.** Every server-side data access
  scoped to a tenant via `tenantProcedure` / `moduleProcedure` /
  `publicTenantProcedure`. Module-owned tables always include
  `tenant_id`.
- **Single-tenant server-action convention** (`bootstrap/update_17`).
  Server actions re-resolve the user's primary tenant via
  `callerForTenant()`. When a tenant-switcher lands, that one helper
  changes.
- **Workspace packages must be in `apps/web/next.config.ts`'s
  `transpilePackages`** (`bootstrap/update_14/17`). All shows surfaces
  ship through `@modules-fm/modules` / `@modules-fm/ui` /
  `@modules-fm/module-kit` — already listed.
- **`mount-paths.ts` CI drift check exists** (`bootstrap/update_15b`).
  `pnpm modules:sync` must regenerate that file with the exact shape
  the CI script polices. After commit 6, the file should regen to
  `['/shows']`.
- **`@dnd-kit/*` is already a `packages/modules` dep** (slice F).
  No new dep needed for Manager drag-reorder.
- **Block schemas use no `.default()` / `.optional()`**
  (`mvp-surfaces/update_07.md` decision 1) — symmetric `BlockDef<TConfig>`
  inference. Settings schemas DO use `.default()` (different surface).

## Architectural decisions (load-bearing)

Detail in the plan file under `## Architectural decisions`. Headlines:

1. **Single unified oRPC provider** replaces `EditorOrpcProvider`.
   Mounted once at the dashboard layout; covers Editors AND
   Manager/Settings.
2. **appRouter composition lives in `apps/web/server/app-router.ts`**.
   `@modules-fm/orpc` exposes `createRequestHandler(router)` and
   `createRouterServerCaller(router, headers)` factories without
   touching the existing back-compat `handleRequest` /
   `createServerCaller` (16 callsites depend on them).
3. **Public route renderers go straight to Drizzle**, not through oRPC.
   `loadUpcomingShows` / `loadShowBySlug` query helpers in
   `shows/server/queries.ts`. The `public.*` procedures stay on the
   router for any external API consumer.
4. **`tenantModules.updateSettings` stays stubbed**; shows owns
   `modules.shows.updateSettings`. Each future module-with-settings
   does the same. Future cleanup workstream can lift to a generic
   JSON-Schema validator.
5. **`ModuleDashboardSlots.Settings` widens** to
   `ComponentType<{ initialSettings?: unknown }>`. Hero/links don't
   ship Settings; non-breaking.
6. **Featured-show picker reuses `modules.shows.list`** via the
   unified provider — no new picker procedure on the editor router.
7. **Drag-reorder via `position INT NOT NULL DEFAULT 0`** column +
   composite `(tenant_id, position, starts_at)` index. New
   `modules.shows.reorder({ ids })` procedure does full O(n) rebalance.
8. **Markdown rendering** via `react-markdown@9` + `remark-gfm` +
   `rehype-sanitize`, packaged as `@modules-fm/ui/components/markdown`.
9. **Tenant-timezone-aware date formatting** via `Intl.DateTimeFormat`
   in `@modules-fm/ui/lib/format`. Tenants pass
   `tenant.moduleSettings.shows.timezone` through.
10. **Asset pipeline** built as reusable primitives: Drizzle migration
    creating bucket + RLS, real `assets.*` router, `<AssetPicker>` +
    `<AssetImage>` UI primitives, public-URL helper. Future modules
    consume them.

## Pre-flight for the next session

```bash
# from repo root /Users/patmw/dev/modules-fm
git status                                       # clean? on shows-module/full-feature?
supabase status || supabase start                # local stack up
cat .env.local | head -25                        # local Supabase pointers (NOT prod)
pnpm install --frozen-lockfile                   # idempotent
pnpm typecheck                                   # baseline green count
```

## State

in progress — next: commit 1 (wiring foundation).

## For the next session

The plan file is the source of truth:
`/Users/patmw/.claude/plans/read-the-docs-carefully-reflective-starfish.md`.
Read sections "Architectural decisions" and "File-by-file plan" before
writing code. Each commit gets its own `update_NN.md` here as it
lands; this update tracks the slice plan only. The session is operating
on local Supabase — every flow must work against `127.0.0.1:54322`
before any deploy talk.
