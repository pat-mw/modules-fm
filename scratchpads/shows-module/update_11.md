# update_11 — Module-route codegen (Slice B MVP) + loading/error follow-up plan

## Goal

Make modules genuinely self-contained inside `packages/modules/src/<slug>/`.
Today the shows PR ships four hand-written files under
`apps/web/app/s/[host]/(modules)/shows/` (1 layout guard + 3 thin page
re-exports) just to satisfy Next.js's filesystem App Router. The user's
intent: zero per-module changes outside the modules package, so the
repo template can be re-used as a generic whitelabel and modules can
be swapped wholesale.

Two stacked PRs off `shows-module/full-feature` (PR #66, currently in
preview-env testing):

- **Slice B** (this update): MVP route codegen. Modules declare
  `routes` on their manifest; `pnpm modules:sync` regenerates the
  shim tree under `(modules)/`. The directory is gitignored except
  for `.gitkeep` + `README.md`.
- **Slice C** (next update): per-segment `loading.tsx` / `error.tsx`
  declared on the manifest, regenerated alongside the page shims.
  Falls back automatically up the route tree per Next.js convention.

Both slices ship with a new authoritative doc at
`apps/docs/content/docs/tenant-routing.mdx` that covers how module
routes mount, what's deferred, and how to grow the manifest schema
later.

## Audit trail of the architecture decision

Why catch-all-resolver was rejected in favor of codegen:

- **Layout persistence across navigation.** A catch-all dispatcher
  re-mounts the whole tree on every URL change; Next.js's filesystem
  layouts use partial rendering to keep layout state alive. Real
  difference for any future module shipping sticky tabs / sidebar.
- **`generateMetadata`, `generateStaticParams`.** Filesystem-tied;
  catch-all would have to reimplement each.
- **`loading.tsx` / `error.tsx` (slice C).** Filesystem-tied; the
  whole point of slice C is to use them, which a catch-all rules out.
- **Routing precedence.** Catch-all changes app-wide semantics
  (module routes start beating builder pages); codegen leaves the
  filesystem authoritative as Next.js documents.

Codegen pays ~250 LOC of one-time scripting in exchange for a
forward-compatible architecture. Manifest schema is additive — every
deferred field can land later without breaking existing modules.

The full comparison lives in
`/Users/patmw/.claude/plans/thread-b-codegen-comparison.md`.

## Slice B — concrete plan

### Manifest contract extension

`packages/module-kit/src/types.ts` — extend the existing
`Capabilities['routes']` field. Today it's `{ mountPath: string }`.
After:

```ts
export type RouteLayout = {
  /**
   * URL pattern relative to mountPath. Filesystem-shaped:
   *   ''                        module root (sits inside the auto-guard)
   *   '[showSlug]'              single dynamic
   *   'products/[slug]'         nested
   *   '(gated)'                 route group (folder, no URL segment)
   * Not yet supported: '[...rest]', '[[...rest]]', parallel/intercepting.
   */
  pattern: string;
  /** Named export from `@modules-fm/modules/<slug>/routes`. */
  export: string;
};

export type RoutePage = {
  pattern: string;
  /** Named export rendered as the page's default. */
  page: string;
};

export type RoutesCapability = {
  /** Reserved URL prefix on every tenant host, e.g. '/shows'. */
  mountPath: string;
  /** Optional layout segments. The module-root guard is always emitted. */
  layouts?: readonly RouteLayout[];
  /** At least one page segment. */
  pages: readonly [RoutePage, ...RoutePage[]];
};
```

The existing `routes?: { mountPath: string }` shape on
`ModuleCapabilities` stays compatible — `mountPath` is preserved,
`pages` is required only when the module wants generated routes.
For backwards-compat during migration, the codegen treats a missing
`pages` field as "no routes to generate" (lets a future module
declare `mountPath` for reservation purposes only).

**Key constraint:** these types live in `module-kit`, which is on the
client side of the module-kit/db boundary. They must stay pure —
no React imports, no Next.js imports.

### Generator: `packages/modules/scripts/module-routes-codegen.ts` (new)

Mirrors the existing `mount-paths-codegen.ts` pattern:
- Pure `buildModuleRouteFiles()` returns `{ files: GeneratedFile[]; mountPaths: readonly string[] }`.
- Side-effecting `writeModuleRouteFiles()` applies them to disk:
  reads `MODULE_REGISTRY`, computes the desired tree, walks the
  current `(modules)/` directory, deletes orphans, writes new files.
- **Safety check:** orphan files are deleted only if they carry the
  auto-generated header line. Hand-written files trigger an explicit
  error so the user has a chance to migrate them.

For each module with `routes` declared:
1. Always emit `<moduleRoot>/layout.tsx` with the existing
   `resolveTenant` + `notFound` guard. If a manifest layout is
   declared at `pattern: ''`, wrap children with that layout's
   exported component; otherwise pass children through.
2. For each non-root layout: emit `<dir>/layout.tsx` as a thin
   re-export.
3. For each page: emit `<dir>/page.tsx` as a thin re-export.

Generated file shape (page):
```tsx
// AUTO-GENERATED by @modules-fm/modules sync — do not edit.
// Source: packages/modules/src/shows/manifest.ts
export { ShowPage as default } from '@modules-fm/modules/shows/routes';
```

Generated file shape (root layout, no manifest layout):
```tsx
// AUTO-GENERATED by @modules-fm/modules sync — do not edit.
import { notFound } from 'next/navigation';
import { resolveTenant } from '@modules-fm/tenant';

export default async function ShowsModuleLayout({
  params,
  children,
}: {
  params: Promise<{ host: string }>;
  children: React.ReactNode;
}) {
  const { host } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant?.enabledModules.includes('shows')) notFound();
  return <>{children}</>;
}
```

This is byte-equivalent to the current hand-written
`apps/web/app/s/[host]/(modules)/shows/layout.tsx` (lines 22-35).

### Validator: `packages/modules/scripts/check-module-routes.ts` (new)

Lighter than the agent's proposal — relies on TypeScript for export
existence (the generated `export { Foo as default } from '@modules-fm/modules/<slug>/routes'`
fails typecheck if `Foo` doesn't exist in the barrel). The validator
only does what tsc can't:

- mountPath uniqueness across modules.
- Pattern uniqueness within a module's pages + layouts.
- For each layout, at least one page must exist at or under its
  pattern (catches dead layout declarations).
- `mount-paths.ts` drift (the existing check folds in here, OR we
  keep both checks — TBD; cleaner to keep them separate per the
  existing pattern).

CI runs this alongside the existing `check-mount-paths` and
`check-vercel-json`.

### sync.ts wiring

`packages/modules/scripts/sync.ts` gets a third codegen call between
`regenerateMountPaths()` and `regenerateVercelJson()`:

```ts
console.log('› regenerating apps/web/app/s/[host]/(modules)/');
const { count } = await regenerateModuleRoutes();
console.log(`  ✓ ${count} file${count === 1 ? '' : 's'} written`);
```

### Shows migration

1. `packages/modules/src/shows/manifest.ts` — extend `routes`:
```ts
routes: {
  mountPath: '/shows',
  pages: [
    { pattern: '', page: 'ShowsIndex' },
    { pattern: '[showSlug]', page: 'ShowPage' },
  ],
},
```
2. `packages/modules/src/shows/routes/index.ts` — already exports the
   right names. No change.
3. Delete `apps/web/app/s/[host]/(modules)/shows/` (3 files: layout,
   page, [showSlug]/page).
4. Run `pnpm modules:sync` → codegen recreates the tree, byte-
   equivalent to the deleted files (modulo the auto-gen header).

### Repo wiring

- **`apps/web/.gitignore`:**
```gitignore
# Generated module route shims — see (modules)/README.md
app/s/[host]/(modules)/*
!app/s/[host]/(modules)/.gitkeep
!app/s/[host]/(modules)/README.md
```
- **`apps/web/app/s/[host]/(modules)/.gitkeep`** — empty file,
  committed so the directory persists.
- **`apps/web/app/s/[host]/(modules)/README.md`** — short note that
  contents are generated, links to `tenant-routing.mdx`.
- **`turbo.json`:** add `@modules-fm/modules#codegen` task; `dev`,
  `build`, `typecheck` depend on it. Keeps fresh clones / Vercel
  builds working without manual intervention.
- **`packages/modules/package.json`:** add `codegen` and
  `check-module-routes` scripts.
- **Root `package.json`:** add `modules:codegen` and
  `modules:check-module-routes` shortcuts.

### Verification (slice B)

**File-level:**
- `pnpm typecheck` → 12/12 green.
- `pnpm modules:codegen` → idempotent (run twice, no diff).
- `pnpm modules:check-mount-paths` → green (no manifest mountPath
  changes).
- `pnpm modules:check-module-routes` → green.
- `pnpm modules:check-vercel-json` → green.
- `apps/web/app/s/[host]/(modules)/shows/` exists and is correctly
  shaped after codegen; nothing under it is committed (gitignored).

**End-to-end against local Supabase, build mode preferred:**
```bash
pnpm build --filter @modules-fm/web
preview_start({ name: 'web-prod' })   # serves the built app on :3000
```
1. `curl http://demo.localhost:3000/shows` → renders the seeded
   shows list, identical bytes to before the refactor (modulo HTML
   whitespace).
2. `curl http://demo.localhost:3000/shows/spring-tour-london` →
   detail page renders.
3. `curl http://demo.localhost:3000/shows/nonexistent` → 404.
4. Disable shows via dashboard → `/shows` 404. Re-enable → 200.
5. `curl http://demo.localhost:3000/` → home page hero block still
   renders (unchanged path).
6. Dashboard `/dashboard/pages/<homeId>` → canvas renders shows
   blocks live (slice A regression check).
7. Dashboard `/dashboard/pages/<homeId>/preview` → preview canvas
   renders shows blocks live.

**Bundle / build sanity:**
- `pnpm build --filter @modules-fm/web` succeeds with no new
  warnings about server-only imports leaking client-side.
- The page-builder palette JS bundle doesn't grow significantly
  (the codegen is server-only; the client side is unchanged).

If dev mode iteration is faster for a particular check, fall back to
`pnpm dev` — both must work.

### Estimated diff size (slice B)

| Area | LOC |
|---|---|
| Generator script | ~140 |
| Validator script | ~70 |
| Manifest type extension | ~30 |
| sync.ts integration | ~10 |
| Module manifest update (shows) | ~6 |
| Gitignore + README + .gitkeep | ~25 |
| Turbo task + package.json scripts | ~20 |
| `tenant-routing.mdx` (new doc) | ~250 |
| `architecture.mdx` §6 update | ~30 (mostly delete) |
| `modules.mdx` cross-link | ~10 |
| **Total** | **~590** (~340 of it is new docs) |
| Files deleted (shims) | 3 |

The LOC estimate is higher than my earlier ~400 number because the
new doc is substantial — that's intentional, the doc is a load-bearing
part of slice B's value.

## Slice C — loading + error states (next stacked PR after B merges)

### Manifest extension

```ts
export type RouteLayout = {
  pattern: string;
  export: string;
  /** Optional named export → emitted as <dir>/loading.tsx default. */
  loading?: string;
  /** Optional named export → emitted as <dir>/error.tsx default. Must be a client component. */
  error?: string;
};

export type RoutePage = {
  pattern: string;
  page: string;
  loading?: string;
  error?: string;
};
```

`loading` / `error` are optional on both layouts and pages. Both
fields fully additive — slice B manifests stay valid.

### Why this works with Next.js's natural cascade

Next.js looks UP the route tree for `loading.tsx` / `error.tsx`. A
module that declares `loading` at the module root automatically
covers every nested page; declaring `loading` on a specific page
overrides the root one for that segment. We expose both axes and
let the file-tree do the fallback.

Concrete example — shows module declares root loading + a richer
loading on the show-detail page:

```ts
routes: {
  mountPath: '/shows',
  layouts: [
    { pattern: '', export: 'ShowsLayout', loading: 'ShowsListSkeleton' },
  ],
  pages: [
    { pattern: '', page: 'ShowsIndex' },
    { pattern: '[showSlug]', page: 'ShowPage', loading: 'ShowDetailSkeleton' },
  ],
},
```

Generated tree:
```
(modules)/shows/
├── layout.tsx           (auto-guard + ShowsLayout wrapper)
├── loading.tsx          (re-exports ShowsListSkeleton — covers /shows by default)
├── page.tsx             (re-exports ShowsIndex; uses parent loading.tsx)
└── [showSlug]/
    ├── loading.tsx      (re-exports ShowDetailSkeleton — overrides parent)
    └── page.tsx         (re-exports ShowPage)
```

`loading.tsx` is a server component that renders while the
async page resolves. `error.tsx` MUST be marked `'use client'` —
the codegen prepends `'use client'` to generated error files.

### Optional convenience: shared default skeletons

Ship `<DefaultModuleLoading slug="shows" />` and
`<DefaultModuleError />` from `@modules-fm/ui`. Modules that don't
want to design their own can reference them by name in the manifest:
```ts
loading: 'DefaultLoading',  // re-exports DefaultLoading from ui
```

But the codegen doesn't need to know about this — it just emits the
re-export, and the module's `routes/index.ts` barrel can re-export
from `@modules-fm/ui` if it wants. Keeps the codegen simple.

### Verification (slice C)

- Add a 1.5s artificial delay to `loadUpcomingShows` (revert before
  commit) → `/shows` shows the skeleton during the delay, then the
  list. Same for `[showSlug]`.
- Throw an error inside `ShowPage` → `error.tsx` fallback renders.
- Remove the override on `[showSlug]/loading.tsx` → re-running the
  delay test shows the parent `loading.tsx` (cascade works).

## New doc: `apps/docs/content/docs/tenant-routing.mdx`

Authoritative reference for how module routes are wired. Sections:

1. **Overview.** What "tenant routing" means in this platform —
   middleware rewrites `<host>.modules.fm/*` → `app/s/[host]/*`,
   the catch-all + module routes coexist under `(modules)/` and
   `[[...slug]]/`.
2. **The catch-all.** What `[[...slug]]/page.tsx` does today —
   tenant resolution, page lookup, server-side block-data prefetch
   via `SERVER_BLOCK_LOADERS`, render via `BlockListRenderer`.
3. **Module routes (the codegen).** How a module declares routes,
   what gets generated, the auto-guard, the `(modules)/` directory
   layout. Example: full shows manifest + generated tree side-by-
   side.
4. **Routing precedence.** Static segments win over `[[...slug]]`;
   that's why module routes resolve before builder pages. Page-slug
   collisions with module mountPaths are caught by
   `pnpm modules:check-mount-paths`.
5. **Loading + error states (slice C).** Manifest fields, file-tree
   fallback semantics, examples.
6. **Deferred capabilities.** Explicit list of what the manifest
   schema doesn't cover yet:
   - `metadata` / `generateMetadata` (each shipping module today
     uses static metadata in the route component instead).
   - `generateStaticParams` (would enable ISR; deferred until a
     module wants pre-generated routes).
   - `segmentConfig` (`dynamic`, `revalidate`, `runtime`,
     `fetchCache`) — useful for force-dynamic pages or ISR;
     deferred until a module needs it.
   - `not-found.tsx` per route (root `notFound()` is enough today).
   - Route handlers (`route.ts` for RSS / sitemap / OG image).
   - Parallel routes (`@slot`).
   - Intercepting routes (`(.)`, `(..)`).
   Each is described in one paragraph with: when it'd matter, what
   the manifest extension would look like, what the codegen change
   would be. Future-me can grep this doc to know what to add.
7. **Whitelabel use case.** How to fork the template: `git rm`
   module folders, run `pnpm modules:sync`, the (modules)/ tree
   reshapes itself.
8. **References.**
   - Architecture spec §6 cross-link.
   - Modules doc cross-link.
   - Next.js App Router docs.

Length target: ~250-300 LOC of MDX.

## Cross-doc updates

- `apps/docs/content/docs/architecture.mdx` §6 "Module routes with
  layout guards" — replace the hand-written shim example with a
  one-paragraph note that shims are generated, link to
  `tenant-routing.mdx`.
- `apps/docs/content/docs/modules.mdx` — section on the `shows`
  module's "Next.js route files (in apps/web)" → swap to
  manifest-declared, cross-link.

## Branch / PR plan

Working branch: `shows-module/route-codegen` (already created off
the slice A tip — `360b49c shows-module: update_10`).

- **Slice B PR:** branch `shows-module/route-codegen` → base
  `shows-module/full-feature` (PR #66). Single commit
  `update_11 — module-route codegen`. Opens once PR #66's preview
  testing is done — the PR can sit as draft until then.
- **Slice C PR:** new branch `shows-module/route-loading-error`
  off slice B's tip → base `shows-module/route-codegen`. Single
  commit `update_12 — loading + error states for module routes`.

Per the stacked-PR feedback memory: after slice A merges to main,
both stacked branches will need `git rebase main` to drop the
duplicated commits. Same after slice B merges to main for slice C.

## Execution notes (slice B as landed)

Slice B implemented per plan. Two adjustments from the original plan:

1. **`.gitignore` lives inside `(modules)/`, not at `apps/web/.gitignore`**.
   The first attempt put `app/s/[host]/(modules)/*` patterns in
   `apps/web/.gitignore` and they didn't match — git treats the
   `[host]` segment as a character class (`h|o|s|t`), so the literal
   directory name `[host]` never matched the pattern. A local
   `.gitignore` inside `(modules)/` with a simple `*` pattern is
   unambiguous. The codegen's `TRACKED_BASENAMES` allow-lists this
   `.gitignore` alongside `README.md`.
2. **No `.gitkeep`**. Originally planned, but redundant — both
   `.gitignore` and `README.md` are tracked, either is enough to
   keep the directory present in git after a whitelabel module strip.
   Removed for clarity.

### Files landed (slice B)

- **New:**
  - `packages/modules/scripts/module-routes-codegen.ts` (~250 LOC)
  - `packages/modules/scripts/check-module-routes.ts` (~140 LOC)
  - `packages/modules/scripts/codegen.ts` (~50 LOC)
  - `apps/web/app/s/[host]/(modules)/.gitignore` (8 LOC)
  - `apps/web/app/s/[host]/(modules)/README.md` (45 LOC)
  - `apps/docs/content/docs/tenant-routing.mdx` (~340 LOC)
- **Modified:**
  - `packages/db/src/schema/core.ts` — extend `ModuleCapabilities['routes']`.
  - `packages/module-kit/src/types.ts` — re-export `RouteLayout` /
    `RoutePage` types.
  - `packages/modules/src/shows/manifest.ts` — declare
    `routes.pages` for the two routes.
  - `packages/modules/scripts/sync.ts` — call
    `writeModuleRouteFiles()` in the sync pipeline.
  - `packages/modules/package.json` — `codegen` and
    `check-module-routes` scripts.
  - `package.json` (root) — same script shortcuts.
  - `turbo.json` — `dev` / `build` / `typecheck` depend on
    `@modules-fm/modules#modules:codegen`; new `modules:codegen`
    and `modules:check-module-routes` tasks.
  - `apps/docs/content/docs/meta.json` — adds `tenant-routing` to
    nav.
  - `apps/docs/content/docs/architecture.mdx` §6 — replace
    hand-written shim example with one paragraph linking to
    `tenant-routing.mdx`.
  - `apps/docs/content/docs/modules.mdx` — manifest example +
    "Next.js route files" section both updated.
- **Deleted (via `git rm`):**
  - `apps/web/app/s/[host]/(modules)/shows/layout.tsx`
  - `apps/web/app/s/[host]/(modules)/shows/page.tsx`
  - `apps/web/app/s/[host]/(modules)/shows/[showSlug]/page.tsx`

### Verification (slice B, build mode against local Supabase)

- `pnpm typecheck` → 13/13 (12 packages + the modules:codegen task
  that turbo schedules as a dep).
- `pnpm modules:codegen` runs idempotent (second call produces the
  same on-disk state).
- `pnpm modules:check-mount-paths`, `check-vercel-json`,
  `check-module-routes` all green.
- `pnpm build --filter @modules-fm/web` succeeds; build output
  lists `/s/[host]/shows` and `/s/[host]/shows/[showSlug]` as
  registered routes — confirms Next.js discovered the generated
  shims.
- `web-prod` launch + smoke against demo tenant:
  - `GET http://demo.localhost:3000/` → 200, "Hello from the demo
    artist" (hero block).
  - `GET http://demo.localhost:3000/shows` → 200, both seeded shows
    (`Spring Tour: London` 11 May, `Spring Tour: Manchester`
    26 Jun).
  - `GET http://demo.localhost:3000/shows/spring-tour-london` → 200,
    detail page with venue and "Get tickets" CTA.
  - `GET http://demo.localhost:3000/shows/nonexistent` → 404.

### Verification gaps (slice B)

- **Disable / enable cycle not re-exercised** in this session.
  Structurally the auto-guard in the generated `layout.tsx` is
  byte-equivalent (modulo function name) to the deleted hand-written
  guard, so the behavior is preserved. update_09 verified this end
  to end on the prior shape.
- **Dashboard canvas + preview regression** not re-exercised.
  Slice B doesn't touch any dashboard code path; slice A's
  `BlockRenderWithData` wrapper continues to drive those surfaces.

## State

complete — slice B landed and locally smoke-tested. Ready to commit,
push, and open the stacked PR off `shows-module/full-feature`.

## For the next session (only if this session pauses before slice B
ships)

Read `update_01.md`, `update_10.md`, this update. The codegen pattern
is documented above; mirror `mount-paths-codegen.ts`. The shows
manifest already has the right routes barrel exports — migration is
mostly mechanical. Verify in build mode (`pnpm build --filter @modules-fm/web`
+ `web-prod` launch config) for the snappier iteration.
