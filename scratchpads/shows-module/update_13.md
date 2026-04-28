# update_13 — final polish round + pages-list module routes (slice C)

## Goal

Last polish pass over slice C before merge. Bundles a batch of UX
fixes the user flagged during testing on the local prod build, plus
the pages-list / slug-validation work the user asked for after seeing
shows ship its first dedicated routes.

## What changed

### UX bug fixes (flagged during testing)

1. **Drawer footer not at bottom on desktop drawer-mode** (took two
   passes). First fix added `flex-1 min-h-0` to the inner container
   so it fills the drawer's interior height. Second fix removed
   `pb-4` from the inner scroll container — `position: sticky
   bottom-0` sticks at the *top* of the container's padding-box, so
   any bottom padding leaves a gap between the footer and the true
   drawer bottom (content visible through the gap when scrolling).
   Padding moved to the footer itself (`pb-4`) which maintains the
   button breathing room without offsetting the sticky position.
   `-mb-4` on the footer dropped (no parent padding to extend into;
   keeping it would have bled below the drawer pane).

2. **Shows Manager flashed "No shows yet" before data loaded.** The
   empty-state check used `ordered.length === 0`, which was true
   during the initial query's pending state. Differentiated
   `list.isPending` (initial fetch in flight) from "actually no
   rows": skeleton renders while pending; empty-state only after the
   query lands with 0 rows. Skeleton matches the row layout (drag
   handle slot, title + venue placeholder bars, edit + delete
   buttons) so the shape doesn't shift when real data arrives.
   Header subtitle reads "Loading…" during pending too.

3. **AssetPicker thumbnail didn't load on edit.** The trigger button
   showed the placeholder when the picker mounted with a pre-existing
   `assetId` because `assetList` was only fetched on dialog open.
   Refresh now also fires on mount when `assetId` is non-null —
   `useEffect` deps widened from `[open]` to `[open, assetId]`.

4. **Upcoming-shows block didn't render row thumbnails.**
   - New oRPC procedure `modules.shows.listUpcomingWithCovers`
     returns `Show[]` with each row joined to its cover asset's
     `storageKey` (or `null`). Separate from `list` so existing
     callers (Manager.tsx, FeaturedShowEditor) keep their stable
     `Show[]` shape.
   - Server loader `loadUpcomingShowsBlockData` mirrors the join in
     its `unstable_cache`-wrapped fetch so the public-route render
     path produces the same shape.
   - `useData` hook calls the new procedure and returns
     `UpcomingShowsRowWithCover[]`.
   - `Render.tsx` adds a square thumbnail (`size-20 sm:size-24`) on
     the left of each row, sourced via `<AssetImageBare>`. Rows
     without a cover render the placeholder slot for layout
     consistency.

5. **Drawer footer pin (slice-C-internal regression).** Already
   covered above (item 1). Listed separately because it was a
   distinct user report.

6. **Asset upload uses DialogDrawer.** Already landed in commit
   `a6db027`; included here in passing because it's part of the
   same UX cluster.

### Pages-list / slug-validation (the larger ask)

The shows module is the first to land dedicated routes (`/shows`,
`/shows/[showSlug]`). Two gaps closed:

7. **`/dashboard/pages` shows module routes as non-interactive
   entries.** New "Module routes" section under the user's editable
   pages listing every `MODULE_REGISTRY` entry whose manifest has a
   `capabilities.routes.mountPath`. Manifest-driven — adding a new
   module with routes makes its mount path appear here automatically.
   Each row carries a "Module" pill, the `mountPath`, and a
   `/dashboard/modules/<slug>` link — no edit / delete buttons (these
   URLs are owned by the module package, not the artist's CMS).

8. **Slug validation against `RESERVED_MOUNT_PATHS`** in:
   - `_actions.ts createPage` (and its mirror `updatePageMeta`):
     pre-flight check returns `{ ok: false, error: "..." }` before
     the oRPC round-trip. Hard-reservation (rejects regardless of
     which modules are enabled for the tenant) so the artist can't
     lose a page by later toggling a module on.
   - `CreatePageDialog`: new `reservedMountPaths` prop, inline
     warning under the slug input matches the existing
     page-collision warning style. Submit button disabled when
     `reservedByModule` is true.

   The orpc-side `pages.ts:assertSlugAllowed` had a TODO comment
   from slice E noting this layered check belongs at the apps/web
   boundary because `@modules-fm/orpc` can't import from
   `@modules-fm/modules` (would close `modules → orpc → modules`).
   Now resolved.

### Misc layout

9. **Pages list desktop container width.** Bumped from `max-w-5xl`
   (1024px) to `max-w-7xl` (1280px) so the table-rich layout has
   room to breathe. Mobile padding (`px-4 sm:px-6 md:px-8`)
   unchanged.

## Verification

- `pnpm typecheck` → 13/13 green.
- `pnpm modules:codegen` → idempotent.
- `pnpm modules:check-mount-paths` / `check-vercel-json` /
  `check-module-routes` → all green.
- `pnpm build --filter @modules-fm/web` → succeeds.
- web-prod smoke at 1280×800 desktop:
  - `/dashboard/pages` shows the home + about pages, then a
    "Module routes" section with the shows entry (`/shows`,
    Manage link → `/dashboard/modules/shows`).
  - Try to create a new page with slug `shows` → submit button
    disabled, inline error: "/shows is reserved by a module's
    routes — pick a different slug." Server-action also rejects
    if bypassed.
  - "+ New show" drawer: full-width pane, content centered in
    `max-w-2xl`, Cancel + Create show side-by-side at the BOTTOM
    of the drawer (no scroll-under).
  - Shows Manager: loading skeleton renders during initial fetch
    (verified by throttling the network); after data lands rows
    show. Empty-state copy only renders when `list.isSuccess &&
    rows.length === 0`.
  - AssetPicker on Edit: opens with the already-uploaded thumbnail
    visible in the trigger immediately (was placeholder pre-fix).
- public routes regression check:
  - `GET /` → 200
  - `GET /shows` → 200, two rows render with **thumbnails on the
    left** (or placeholder slots when a show has no cover).
  - `GET /shows/spring-tour-london` → 200, detail page unchanged.

## Files changed

**Dashboard / pages list:**
- `apps/web/app/(platform)/dashboard/(shell)/pages/page.tsx` —
  `max-w-7xl`; collect module routes from `MODULE_REGISTRY`; render
  the new "Module routes" section (mobile cards + desktop table);
  pass `RESERVED_MOUNT_PATHS` to `CreatePageDialog`.
- `apps/web/app/(platform)/dashboard/(shell)/pages/_actions.ts` —
  pre-flight `RESERVED_MOUNT_PATHS` check in `createPage`.
- `apps/web/app/(platform)/dashboard/(shell)/pages/_components/create-page-dialog.tsx`
  — new `reservedMountPaths` prop; inline warning + disabled-submit
  on collision.
- `apps/web/app/(platform)/dashboard/pages/[pageId]/_actions.ts` —
  pre-flight check in `updatePageMeta` for slug-rename path.

**UI primitives:**
- `packages/ui/src/components/dialog-drawer.tsx` — `flex-1 min-h-0`
  on inner container so the sticky footer pins to the drawer's
  actual bottom edge.
- `packages/ui/src/components/blocks/asset-picker.tsx` — refresh
  on mount when `assetId` is set so the trigger thumbnail renders
  immediately on Edit-show open.

**Shows module:**
- `packages/modules/src/shows/server/orpc.ts` — new
  `listUpcomingWithCovers` procedure.
- `packages/modules/src/shows/server/loaders.ts` — server loader
  enriches each row with `coverStorageKey`; new
  `UpcomingShowsRowWithCover` type.
- `packages/modules/src/shows/blocks/upcoming-shows/useData.ts` —
  switched to `listUpcomingWithCovers`.
- `packages/modules/src/shows/blocks/upcoming-shows/Render.tsx` —
  square thumbnail on the left of each row.
- `packages/modules/src/shows/dashboard/Manager.tsx` — loading
  skeleton + pending-state subtitle.

## Decisions explicitly NOT made

- **Tenant-scoped reserved paths.** Considered: only block slugs
  matching the mount path of *enabled* modules. Rejected — hard
  reservation is safer (the artist can never lose a page by toggling
  a module on later). Lower friction for tenants who only enable
  some modules: the slugs of disabled-module routes stay reserved
  but those modules' UIs aren't surfaced to them anyway.
- **Loading skeleton in featured-show Editor's picker dropdown.**
  The Manager's loading state was the urgent UX hit. The Editor's
  picker uses a native `<select>` whose options are populated when
  the query resolves; no equivalent flash-of-empty problem.
- **Generic Loading / Error component primitives in `@modules-fm/ui`**
  — already deferred per `update_12.md`'s "Decisions explicitly NOT
  made". This polish round didn't lift them.

## Workstream final state

The `shows-module` workstream lands across three stacked PRs:

| PR | Branch | Tip | Lands |
|---|---|---|---|
| **#66** | `shows-module/full-feature` | `360b49c` | Slice A — first full-feature module: blocks (upcoming-shows + featured-show), oRPC router, schema, settings, dashboard Manager + Settings, public `/shows` + `/shows/[slug]` routes, asset pipeline, canvas/preview live data |
| **#68** | `shows-module/route-codegen` | `f2342f6` | Slice B — module-route codegen + `tenant-routing.mdx` doc + 3 CI fixes (env stubs, codegen scoped to apps/web, `docs` package rename to `@modules-fm/docs`) |
| **#69** | `shows-module/route-loading-error` | (pending push) | Slice C — `loading.tsx` / `error.tsx` codegen + 9 bundled UX fixes (DialogDrawer drawerDesktop / max-w / sticky footer, AssetPicker DialogDrawer + thumbnail-on-mount + .query/.mutate fix, mobile overflow on `/dashboard/modules/<slug>`, inspector auto-link to module manager, manifest-driven pages-list module-routes + slug validation, upcoming-shows row thumbnails, Manager loading skeleton, pages list `max-w-7xl`) |

All three PRs are draft; CI is green on #66, expected green on #68
after the docs rename, and slice C verifies locally.

Merge sequence (per stacked-PR feedback memory):
1. Test #66 on Vercel preview — promote to ready, merge.
2. `git rebase main` on #68 to drop duplicated commits, push, test
   on Vercel preview, promote, merge.
3. Same on #69.

## State

complete — slice C ready to push. Workstream complete pending the
sequenced merges above.

## For the next session (post-merge)

If the next session opens after these PRs land:

- **Generic `<DefaultModuleLoading>` / `<DefaultModuleError>`**
  primitives in `@modules-fm/ui` so a module without bespoke
  skeletons can declare `loading: 'DefaultLoading'` and re-export
  it. Deferred per `tenant-routing.mdx`'s "Deferred capabilities"
  list.
- **Manifest schema additions** when a real consumer arrives:
  `metadata` / `generateMetadata`, `generateStaticParams`,
  `segmentConfig`, route handlers (`route.ts`), parallel routes,
  intercepting routes. Each described in `tenant-routing.mdx`
  with the manifest extension shape sketched out.
- **Manager UI thumbnails.** The `ShowRow` in the dashboard
  Manager doesn't show the cover thumbnail today (the upcoming-
  shows BLOCK does, after this update). Adding it to Manager would
  use the same `coverStorageKey` join we just shipped — could be
  exposed via `listUpcomingWithCovers({ includePast: true })` or
  a parallel `listAllWithCovers`.
- **Page-builder "+ New page" dialog could also become a
  DialogDrawer.** It's a smaller form than the show dialog so the
  centered Dialog still fits, but for consistency the same
  pattern would apply.
