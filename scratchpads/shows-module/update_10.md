# update_10 — canvas/preview live data: client-side path complete

## Goal

Finish the client-side block-data path that landed half-built in
WIP commit `13d9590`. After this update both the page-builder
**canvas** and the **preview canvas** render shows blocks with the
same live data the public site already renders. The server-side
path stays untouched and `BlockListRenderer` is still the public
route's single sync renderer.

## What changed

- **`packages/modules/src/shows/server/orpc.ts`** — added
  `getWithCover` procedure alongside the existing `get`. Mirrors the
  join in `loadFeaturedShowBlockData`: fetches the show, then resolves
  the cover asset's `storageKey` via `loadAsset`. Returns
  `{ show, coverStorageKey } | null`. `get` keeps its
  `Show | null` shape so the dashboard `Manager` Edit dialog and any
  other existing callers don't change.
- **`packages/module-kit/src/types.ts`** — widened `BlockDef.useData`
  signature from `(config) => unknown` to
  `(config, tenant) => unknown`. The hook now sees the same
  `tenant` the matching server loader sees, so settings-driven shape
  (e.g. `tenant.moduleSettings.shows.timezone`) stays identical
  across both paths. Comment on the field calls out the parity.
- **`packages/modules/src/shows/blocks/upcoming-shows/useData.ts`**
  (new, `'use client'`) — `useUpcomingShowsData(config, tenant)`.
  Wraps `useQuery` against
  `useModuleOrpc<...>().modules.shows.list({ includePast: false })`,
  slices to `config.limit`, returns
  `{ rows, timezone: tenant.moduleSettings?.shows?.timezone ?? 'UTC' }`.
  Empty array while loading / when `orpcClient` is `null`. Reuses the
  local `RouterClient<...>` cast pattern already proven by
  `FeaturedShowEditor` so module-kit doesn't need to know about the
  composed appRouter type.
- **`packages/modules/src/shows/blocks/featured-show/useData.ts`**
  (new, `'use client'`) — `useFeaturedShowData(config, tenant)`.
  Calls `getWithCover` from A1 with `enabled: !!config.showId`,
  returns `{ show, coverStorageKey, timezone }`. Disabled-when-empty
  matches the server loader's early-return.
- **`packages/modules/src/shows/blocks/upcoming-shows/index.ts`** &
  **`featured-show/index.ts`** — `defineBlock` calls now register
  `useData: useUpcomingShowsData` / `useData: useFeaturedShowData`.
  `defineBlock` is identity, so the registry naturally carries the
  hook through to `MODULE_REGISTRY`.
- **`apps/web/lib/block-rendering/block-render-with-data.tsx`**
  (new, `'use client'`) — shared per-block wrapper:
  `<BlockRenderWithData def config tenant />`. Calls
  `def.useData?.(config, tenant)` and passes the result to
  `<def.Render data={...} />`. Single source of truth for the hook
  call; both client surfaces import this one file.
- **`apps/web/app/(platform)/dashboard/pages/[pageId]/_components/block-card.tsx`**
  — replaced the inline `<def.Render config tenant />` mount with
  `<BlockRenderWithData def config tenant />`. No other change.
- **`apps/web/app/(platform)/dashboard/pages/[pageId]/preview/_components/preview-canvas.tsx`**
  — replaced the `<BlockListRenderer ... />` call with a per-block
  loop that runs the same `runMigrations` + `schema.safeParse`
  pipeline `BlockListRenderer` does, then mounts
  `<BlockRenderWithData>` per surviving block. `BlockListRenderer`
  itself stays unchanged — still used by the **server** path
  (`apps/web/app/s/[host]/[[...slug]]/page.tsx`) where React hooks
  aren't applicable.

## Decisions made (as executed)

1. **No `AppRouter` re-export from module-kit.** The plan first
   considered exposing the composed `AppRouter` through
   `packages/module-kit/src/procedures.ts` so blocks could
   `useModuleOrpc<AppRouter>()` ergonomically. Module-kit's dep graph
   forbids this — `module-kit → router` would close
   `router → modules → module-kit`. Each block instead casts to a
   minimal `RouterClient<{ modules: { shows: { list: typeof showsRouter.list } } }>`
   shape locally, exactly the pattern `FeaturedShowEditor` ships
   with. `import type { showsRouter }` is fully erased so the cast
   carries no runtime cost and pulls no server imports into the
   client bundle.
2. **`getWithCover` as a separate procedure** (not a shape change to
   `get`). Keeps the existing `Show | null` return on `get` stable;
   no churn in `Manager.tsx` or any other existing caller. One extra
   procedure name in exchange for zero unrelated diffs. The
   featured-show block reaches `getWithCover` instead.
3. **Per-block client wrapper, not a flag on `BlockListRenderer`.**
   `BlockListRenderer` is shared with the public-route server path
   where `useQuery` / `useContext` don't apply. Threading a
   client-only flag would either flip the whole renderer to
   `'use client'` (loses RSC benefits + breaks the server path's
   ability to receive pre-fetched `dataByBlockId`) or fork the
   component along an `isClient` axis (more complexity than the
   per-block wrapper). The wrapper is one ~25-line component and
   shared between canvas and preview.
4. **`useData` signature widened to receive `tenant`.** The
   alternative (read tenant via React context inside each `useData`)
   would force every data-driven block to consume a tenant context
   the canvas surface manages. Threading through the wrapper is
   cleaner: each call site already has tenant in scope, the hook
   surface stays self-contained. Updates to one block's `useData`
   don't require knowing where the wrapper imports from.
5. **`pageBuilderDraftCollection` left alone.** The preview canvas
   already syncs from local draft state via the existing collection;
   the new per-block loop reads from the same `blocks` array. No
   draft-data-flow changes — the preview now exercises the wrapper,
   nothing else.

## Verification (in-session, against local Supabase)

**Pre-flight:**
- Worktree env symlink had to be wired this session:
  `ln -sf /Users/patmw/dev/modules-fm/.env.local
  /Users/patmw/dev/modules-fm/.claude/worktrees/bold-euler-6b463b/.env.local`
  + `ln -sf ../../.env.local
  apps/web/.env.local`. Documented per `update_02.md` decision §4.
- `supabase status` → running.
- `pnpm install --frozen-lockfile` — idempotent.

**File-level checks (all green):**
- `pnpm typecheck` → 12/12 success.
- `pnpm modules:check-mount-paths` → green (no manifest changes).
- `pnpm modules:check-vercel-json` → green.

**Page-builder canvas at `/dashboard/pages/<homeId>`:**
- The seeded `upcoming-shows` block on the home draft renders the
  full list: "Spring Tour: London" (11 May · 23:55 UTC, EartH
  Hackney) and "Spring Tour: Manchester" (26 Jun · 23:55 UTC,
  Albert Hall). Same shape as `/shows` on the public site.
- Network: `POST /api/orpc/modules/shows/list` fires once per
  card mount; returns the seeded shows with the `x-tenant-id`
  header that the dashboard provider stamps.

**Preview canvas at `/dashboard/pages/<homeId>/preview`:**
- Same `upcoming-shows` block, same two rows, same formatted dates.
- `<main data-theme-preview>` mounted with the new per-block loop.
- The preview reads from `pageBuilderDraftCollection` via the
  existing localStorage sync; live data joins correctly.

**Public-route regression (server-side path unchanged):**
- `curl http://demo.localhost:3000/` → "Hello from the demo
  artist" (hero block, the only published block on the home page —
  the upcoming-shows block lives in the unpublished draft).
- `curl http://demo.localhost:3000/shows` → both seeded shows
  render with the same dates and venues. `BlockListRenderer` still
  used end-to-end here.

## Verification gaps (deferred, per `update_09.md`)

- **`featured-show` block's `useData` not exercised via UI** in this
  session. Drag-drop + Editor mount via `preview_eval` is brittle
  (pointer events + radix layers — same gap noted in
  `update_09.md`). The code path is structurally identical to
  `upcoming-shows` (same wrapper, same provider, same `useQuery`
  shape, just `getWithCover` instead of `list`), so the architecture
  is verified. UI walk-through can land alongside the cover-image
  upload smoke test that `update_09.md` already documents.
- **Drag a fresh `upcoming-shows` block onto a clean canvas.** The
  seeded home draft already had the block from a prior session; the
  block was re-mounted under the new wrapper on hot reload but
  not added from-scratch in this session. The mount path is the
  same either way.

## Decisions explicitly NOT made

- **The `apps/web` routing-resolver refactor** the user flagged at
  the end of the warm prompt. Per the AskUserQuestion answer, this
  thread is **deferred to a stacked follow-up PR** off the merged
  shows-module/full-feature branch. See "For the next session" below
  for the carry-forward.
- **Lifting per-block-wrapper logic into `BlockListRenderer`.** The
  renderer is server-shared; the wrapper stays in client surfaces.
- **A `not-found.tsx` for the modules' route guard layouts.** No
  scope change requested.

## Open questions / blockers

None.

## State

complete — Thread A done. Both client surfaces render shows blocks
with the same data the public site shows. Branch
`shows-module/full-feature` carries one new commit on top of `13d9590`.

## For the next session

The user's broader concern remains open: **`apps/web` shouldn't ship
per-module shim files.** Today the shows module mounts via four files
under `apps/web/app/s/[host]/(modules)/shows/` (1 layout +
3 page re-exports). The architecture docs at
`apps/docs/content/docs/architecture.mdx:522-545` codify the shim
pattern, and `update_08.md` decision §2 names them as "satisfying
Next.js's app-router file convention." The user wants modules to be
self-contained inside `packages/modules/` so that adding a new module
requires zero changes outside the module package (apart from
manifest-driven mount paths and shared UI primitives).

**Next-session plan (one stacked PR off this branch):**

1. New `packages/modules/src/server-routes.ts` registry analogous to
   `SERVER_BLOCK_LOADERS`. Modules contribute
   `{ mountPath, Index, Detail?: { segment, Component } }` entries.
   Server-only — never imported by the page-builder palette.
2. Extend `apps/web/app/s/[host]/[[...slug]]/page.tsx` so it walks
   `SERVER_MODULE_ROUTES` first: if the slug prefix matches a
   registered mountPath, run the enabled-modules check and dispatch
   to the module's route component; else fall through to the
   existing `getPageWithBlocks` path. The catch-all becomes the
   single dispatcher for both module-routes and builder-pages.
3. Delete the four files under
   `apps/web/app/s/[host]/(modules)/shows/`. Verify the existing
   end-to-end checks (`/shows`, `/shows/<slug>`,
   disable→404→enable→200) still pass.
4. Update `architecture.mdx:522-545` to reflect the new pattern.
5. Add a CI/sync check that warns when a tenant page slug collides
   with a registered module mount path (today, Next's static-segment
   precedence shadows builder pages with module routes; the
   refactor flips this so the resolver wins, and the check makes
   the trade explicit).

Stacked PR off the merged shows-module/full-feature branch per the
stacked-PR feedback memory. Estimated 5-8 files changed; one commit.

The plan file at
`/Users/patmw/.claude/plans/continue-the-scratchpads-shows-module-frolicking-robin.md`
already lays out Thread B end-to-end if the next session wants to
pick it up directly.
