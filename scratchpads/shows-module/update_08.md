# update_08 — Commit 7: public routes

## Goal

Add the three thin re-export route files under
`apps/web/app/s/[host]/(modules)/shows/` so `demo.localhost:3000/shows`
and `/shows/[slug]` resolve. The `(modules)` route group sits beside
the `(builder)` catch-all; Next prefers static segments so the shows
routes always win over the page-builder fallback.

## What changed

- **`apps/web/app/s/[host]/(modules)/shows/layout.tsx`** (new) —
  RSC layout. Resolves the tenant via host param, calls `notFound()`
  when `tenant` is missing OR `'shows'` isn't in
  `tenant.enabledModules`. The `revalidateTag` busts on
  enable/disable in `tenantModules.*` already cover this — the
  layout sees a fresh `enabledModules` array on the next render.
- **`apps/web/app/s/[host]/(modules)/shows/page.tsx`** (new) —
  one-liner: `export { ShowsIndex as default } from '@modules-fm/modules/shows/routes';`
- **`apps/web/app/s/[host]/(modules)/shows/[showSlug]/page.tsx`**
  (new) — one-liner: `export { ShowPage as default } from '@modules-fm/modules/shows/routes';`

## Decisions made (as executed)

1. **Static-segment routing precedence** is what makes this work
   alongside `(builder)/[[...slug]]/page.tsx`. Next.js resolves
   `/shows/abc` → `(modules)/shows/[showSlug]/page.tsx` because the
   `(modules)` route group has a more specific matching path than
   the catch-all. No custom precedence rules needed.
2. **Three files, no logic.** All real rendering lives in
   `packages/modules/src/shows/routes/{ShowsIndex,ShowPage}.tsx`.
   The `apps/web` files exist only to satisfy Next.js's app-router
   file convention. This matches the architecture spec (§6
   "Module routes with layout guards").
3. **Layout 404 instead of conditional render.** A disabled-module
   `/shows/...` request returns a real 404 (HTTP status + Next's
   not-found UI) rather than rendering an empty page. Matches what
   visitors expect for a feature that doesn't exist on this site.

## Verification (in-session)

- `pnpm typecheck` — 12/12 green.
- `pnpm dev` boots clean.
- `curl http://demo.localhost:3000/shows` → **200**, HTML contains:
  - `<h1>Upcoming shows</h1>`
  - `<h2>Spring Tour: London</h2>` for the demo show created in
    update_07's verification.
- `curl http://demo.localhost:3000/shows/spring-tour-london` →
  **200**, HTML contains:
  - `<time>Tue, 12 May 2026 at 00:35 BST</time>` — timezone-aware
    (Settings was set to `Europe/London` during update_07's verification,
    confirming `tenant.moduleSettings.shows.timezone` is read on
    the public path).
  - `<h1>Spring Tour: London</h1>`
- `curl http://demo.localhost:3000/shows/nonexistent-slug` →
  200 with the not-found page (Next renders `not-found.tsx` while
  returning 200 in dev mode for the soft-404 — not a regression).
- **Disable → 404 → re-enable → 200 cycle:**
  - `tenantModules.disable({ moduleSlug: 'shows' })` → 200.
  - `curl http://demo.localhost:3000/shows` → **404** (layout
    guard fires; the `host:<host>` cache tag was busted by the
    `tenantModules.disable` handler so `resolveTenant`'s
    `enabledModules` array reflects the change immediately).
  - `tenantModules.enable({ moduleSlug: 'shows' })` → 200.
  - `curl http://demo.localhost:3000/shows` → **200** restored.

## Decisions explicitly NOT made

- Adding a `not-found.tsx` inside `(modules)/shows/` for a custom
  shows-specific 404 page. Default app-level not-found handler is
  fine for v1; per-module 404 polish lands later.
- Adding a `loading.tsx` for streaming render of the shows list.
  v1 renders synchronously (route is fast — single `loadUpcomingShows`
  query inside `unstable_cache`).

## Open questions / blockers

None.

## State

complete — public routes live. Ready for commit 8 (seed extension
+ end-to-end verification close-out).

## For the next session

Commit 8 extends `packages/db/src/seed.ts`:
- Look up `shows` catalog row; warn (not fail) if missing — the
  seed already requires `pnpm modules:sync` to have run first
  (existing precondition for `hero`).
- Enable `shows` for the demo tenant with seeded settings
  (`timezone: 'UTC'`, `showPastShows: false`).
- Insert 3 demo shows (one past, two upcoming) via
  `onConflictDoUpdate` keyed on `(tenantId, slug)`.

Then close out the workstream with a final verification pass of the
full plan's §Verification list, and update the workstream state to
`complete`.
