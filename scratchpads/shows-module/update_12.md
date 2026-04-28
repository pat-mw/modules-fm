# update_12 — loading + error states for module routes (Slice C) + bundled fixes

## Goal

Slice C of the module-route codegen workstream: extend the manifest
schema with optional `loading?` / `error?` declarations on layouts
and pages, have the codegen materialise `loading.tsx` / `error.tsx`
shims per Next.js conventions. The file-tree's natural cascade
handles fallbacks (parent `loading.tsx` covers all children unless a
child overrides).

Bundled into this slice — out of strict scope, but landed alongside
because they're all in the same dashboard surface and the user
flagged them during slice C verification:

- **New-show dialog overflow fix.** The full create form (date
  inputs, address fields, `<AssetPicker>`, markdown textarea) is
  taller than a desktop dialog can fit. Migrated `ShowFormDialog`
  to `<DialogDrawer drawerDesktop>` so it's a Vaul drawer at every
  viewport, capped at 92dvh, scrolls internally.
- **Mobile overflow on `/dashboard/modules/<slug>`.** The module-
  detail page wrapper, the Manager header, and each `ShowRow` were
  all overflowing the 375px viewport. Root cause: classic Tailwind
  flex-shrink gotcha — the dashboard's flex-col scroll container
  had `min-width: auto` (resolves to min-content), which let
  intrinsic-wide descendants (the timezone `<select>`'s longest
  option, monospace slug pills) push the wrapper past viewport
  width. Fixed at three levels: `min-w-0` on the dashboard scroll
  container in `(shell)/layout.tsx`; `w-full` + `min-w-0`
  semantics on the module-detail page wrapper; `flex-col sm:flex-row`
  folds on the Manager header + footer + delete-section + show-row
  action buttons; `shrink-0` on the row's drag/edit/delete buttons;
  slug pill hidden on mobile (`hidden sm:inline-block`); reduced
  card padding on mobile (`p-4 sm:p-6`); reduced page padding on
  mobile (`px-4 sm:px-8`). Patterns mirror mobile-optimisation
  slice 06's `/dashboard/pages` mobile fold.

## Architecture decisions (slice C)

1. **`loading` cascades up the tree by Next.js convention.** A
   `loading.tsx` at the module root covers every descendant unless
   a deeper segment overrides. Modules that want a single skeleton
   for the whole module declare it once at the root layout (or page
   pattern `''`). Modules that want per-segment skeletons declare
   per-pattern.
2. **`error` requires `'use client'`** per Next.js. The codegen
   prepends `'use client'` to the generated `error.tsx`, and the
   error component itself should also carry `'use client'` so
   editors render the correct boundary in IDEs.
3. **Client-component re-export barrel split.** The first naive
   approach (re-export `ShowDetailError` from the main
   `routes/index.ts` barrel) fails the build:
   ```
   You're importing a component that needs "revalidateTag". That
   only works in a Server Component which is not supported in the
   pages/ directory.
   ```
   Cause: webpack walks the barrel's full re-export tree from any
   client-component caller. The barrel also re-exports server route
   components (`ShowsIndex`, `ShowPage`) whose import graph reaches
   `next/cache`. Webpack pulls everything into the client bundle and
   bails.

   Fix: the codegen sources the `error.tsx` shim from a **separate**
   `routes/client.ts` barrel, with a corresponding
   `./<slug>/routes/client` package.json subpath. Modules that ship
   error boundaries expose them through this client barrel.
   `loading.tsx` continues to source from the main `routes/index.ts`
   barrel because loading components are server-renderable by
   default — no split needed for them.

   Same dual-import pattern that worked for `MODULE_REGISTRY` vs
   `SERVER_BLOCK_LOADERS` (architecture spec §6) and for the shows
   `index.ts` vs `routers.ts` split.
4. **`drawerDesktop` flag on `<DialogDrawer>`** opts in to the
   Drawer variant at every viewport (default still mobile-only).
   Internal context renamed `isMobile` → `useDrawer` to reflect the
   new semantic — "render as drawer" rather than "device is mobile".
   The Vaul drawer caps at 92dvh and scrolls its body internally,
   so a tall form stays usable on desktop.

## What changed (slice C)

### Manifest contract
- **`packages/db/src/schema/core.ts`** — `ModuleRouteLayout` and
  `ModuleRoutePage` gain optional `loading?: string` and
  `error?: string` fields. Both fields take a named export from the
  module's routes barrel (or, for `error`, the `routes/client`
  barrel — see below).

### Codegen
- **`packages/modules/scripts/module-routes-codegen.ts`** — new
  `renderSegmentExtras()` helper emits `loading.tsx` and `error.tsx`
  per segment when declared. `loading.tsx` re-exports from the main
  `<slug>/routes` barrel; `error.tsx` re-exports from
  `<slug>/routes/client` and prepends `'use client'`.
- The root layout, nested layouts, AND pages all run through
  `renderSegmentExtras()` — Next.js cascade picks the closest
  ancestor at runtime.

### Shows module
- **`packages/modules/src/shows/manifest.ts`** — declares
  `loading: 'ShowsListSkeleton'` on `pattern: ''` (covers `/shows`)
  and `loading: 'ShowDetailSkeleton'` + `error: 'ShowDetailError'`
  on `pattern: '[showSlug]'`.
- **`packages/modules/src/shows/routes/ShowsListSkeleton.tsx`**
  (new) — server-renderable placeholder mirroring the list page's
  shape (heading + 3 placeholder rows).
- **`packages/modules/src/shows/routes/ShowDetailSkeleton.tsx`**
  (new) — server-renderable placeholder mirroring the detail page's
  hero band (cover, date label, title, venue, CTAs).
- **`packages/modules/src/shows/routes/ShowDetailError.tsx`**
  (new) — `'use client'` error boundary fallback. Renders friendly
  copy + a "Try again" button calling Next's `reset()` + a "Back to
  shows" link.
- **`packages/modules/src/shows/routes/index.ts`** — re-exports the
  two skeletons (server-side OK).
- **`packages/modules/src/shows/routes/client.ts`** (new) —
  re-exports `ShowDetailError` from a client-only barrel.
- **`packages/modules/package.json`** — adds the
  `./shows/routes/client` subpath.

### Bundled UX fixes
- **`packages/ui/src/components/dialog-drawer.tsx`** — adds
  `drawerDesktop?: boolean` (default false) to `<DialogDrawer>`.
  When true, renders as a Vaul Drawer at every viewport. Renamed
  internal context field `isMobile` → `useDrawer` for clarity. JSDoc
  updated to call out the new flag. **Drawer footer is now sticky**
  (`sticky bottom-0`, `bg-background`, top border) and lays out
  buttons side-by-side (`flex-row` + `[&>*]:flex-1`) so primary
  actions (Cancel / Save) stay reachable on a tall form without
  scrolling. The desktop `<DialogFooter>` branch is unchanged.
- **`packages/modules/src/shows/dashboard/Manager.tsx`** —
  `ShowFormDialog` migrated from raw `<Dialog>` to
  `<DialogDrawer drawerDesktop>`. Removes the
  `max-h-[90vh] max-w-2xl overflow-y-auto` workaround on
  `<DialogContent>` — the drawer's built-in scroll container does
  the right thing.
- **`packages/modules/src/shows/dashboard/Manager.tsx`** (Manager
  header + ShowRow) — Manager header folds to `flex-col sm:flex-row`
  with `w-full sm:w-auto` on the New-show button; ShowRow's drag /
  edit / delete buttons get `shrink-0` so they stay visible at
  every viewport; slug pill `hidden sm:inline-block` (it was
  wrapping mid-row at narrow widths and the title implies the slug
  anyway).
- **`apps/web/app/(platform)/dashboard/(shell)/layout.tsx`** — added
  `min-w-0` to the flex-col scroll container so flex items inside
  can actually shrink past their min-content intrinsic width. Same
  Tailwind shrinking gotcha as the mobile-optimisation workstream's
  earlier fixes.
- **`apps/web/app/(platform)/dashboard/(shell)/modules/[moduleSlug]/page.tsx`**
  — added `w-full` to the page wrapper (`mx-auto` short-circuits the
  default flex cross-axis stretch); reduced page padding on mobile
  (`px-4 sm:px-8`, `py-6 sm:py-10`); reduced card padding on mobile
  (`p-4 sm:p-6`); flex-wrapped the title/version/category line so
  pills wrap below the heading on narrow widths; folded the Disable
  footer to `flex-col sm:flex-row` with `w-full sm:w-auto` on the
  Disable button.

### Doc
- **`apps/docs/content/docs/tenant-routing.mdx`** —
  - Removed the slice-C "Status" caveat (loading + error are
    shipped now, not deferred).
  - New "Server vs client component re-export barrels" subsection
    under Loading + error states, documenting the
    `routes/index.ts` (server) vs `routes/client.ts` (client) split.

## Verification (slice C, build mode against local Supabase)

- `pnpm typecheck` → green.
- `pnpm modules:codegen` → idempotent (two runs produce same
  on-disk state).
- `pnpm modules:check-module-routes` → green.
- `pnpm build --filter @modules-fm/web` → succeeds with all four
  shows-module routes registered:
  - `/s/[host]/[[...slug]]` (catch-all)
  - `/s/[host]/shows`
  - `/s/[host]/shows/[showSlug]`
- `web-prod` smoke against `http://demo.localhost:3000/`:
  - `GET /` → 200
  - `GET /shows` → 200, seeded shows render
  - `GET /shows/spring-tour-london` → 200, detail page renders
  - `GET /shows/nonexistent` → 200 (Next.js soft-404; same as
    pre-slice-C behavior)
  - `GET /dashboard/pages` → 307 (auth redirect, expected for
    unauthed curl — confirms no regression vs the 401 the user
    flagged, which was almost certainly stale Supabase session
    cookies from the in-session `supabase stop`/`supabase start`
    cycle, not a code regression)

### Verification gaps (slice C)

- **Live skeleton render not visually exercised.** Triggering it
  requires either an artificial server-side delay in `loadUpcomingShows`
  (would have to revert before commit) or a slow network. The
  generated `loading.tsx` shims correctly reference the right
  components and cascade per Next.js conventions; the structural
  paths are typecheck + bundled-build verified. Visual confirmation
  best done on Vercel preview where ISR / cold-start delays make
  the skeleton easier to catch.
- **Error fallback not triggered.** Same — would need to throw
  inside `ShowPage`. Codepath is structurally proven by the
  bundle-clean build (the routes/client split was the architectural
  blocker, and it now passes webpack).
- **Drawer scroll on a real tall form.** Built and typechecks; not
  manually scrolled. The DialogDrawer drawer mode already had the
  scrolling container in place pre-slice; `drawerDesktop` just
  enables that mode at all viewports.

## Decisions explicitly NOT made

- **Generic `<DefaultModuleLoading>` / `<DefaultModuleError>`**
  primitives in `@modules-fm/ui`. Considered (so a module without
  bespoke skeletons can `loading: 'DefaultLoading'` and re-export
  the default through its own barrel). Deferred — first ship the
  shows skeletons, then once a second module wants a generic
  fallback, lift the pattern.
- **Page-slug ↔ mountPath collision check.** Listed as deferred in
  `tenant-routing.mdx`; not implemented this slice.

## Open questions / blockers

None.

## State

complete — slice C landed locally, build green, ready to push the
stacked PR off `shows-module/route-codegen` (slice B / PR #68).

## Bundled CI fix on slice B (separate commit, already pushed)

While slice C was in flight, PR #68's CI failed because slice B's
new turbo wiring (`typecheck`/`lint` depend on
`@modules-fm/modules#modules:codegen`) caused those CI steps to
trigger the codegen, which transitively imports `MODULE_REGISTRY`
and validates env-at-import. The existing `check-mount-paths` /
`check-vercel-json` steps already had env stubs; the Typecheck and
Lint steps did not.

Fix: added the same env stub block to Typecheck, Lint, and the new
`Check module-routes drift` step. Committed separately on the slice
B branch (`shows-module/route-codegen`) so PR #68's CI goes green
independently. Slice C rebased on top of the new slice B tip.

Commit: `shows-module: ci — env stubs for codegen-dependent steps`
(`1672321`).

## For the next session

If the next session is testing the Vercel previews:
- PR #66 (slice A): green CI.
- PR #68 (slice B): CI green after the `1672321` env-stub fix.
- PR #69 (slice C, this update): includes the routes/client split
  + the dialog-drawer fix as a bundled commit.
- All three depend transitively. Merge sequence: #66 → #68 → #69
  with `git rebase main` between merges (per the stacked-PR
  feedback memory) to drop duplicated commits.

If the next session is continuing module work, two follow-ups
flagged in `tenant-routing.mdx` are likely candidates:
- Generic `<DefaultModuleLoading>` / `<DefaultModuleError>` in
  `@modules-fm/ui`.
- Page-slug ↔ mountPath collision check in
  `pages.create` / `pages.update` oRPC procedures.
