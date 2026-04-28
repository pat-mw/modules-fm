# update_03 — Slice B: tenant_settings + dashboard chrome opt-in

## Goal

Per-tenant opt-in to apply the tenant's saved theme to the entire
dashboard chrome — the operator-side complement to slice A's mode
toggle. Settings live on a new generic `tenant_settings` table whose
JSONB `preferences` column extends without migrations.

## Entry state

- Branch `dashboard-theme-updates/update-03-tenant-settings`,
  stacked on slice A (`update-02-sidebar-mode-toggle`, PR #74).
- Workstream kickoff at `update_01.md` with the locked-in decisions
  from the user (per-tenant flag, JSONB shape, warning row when no
  theme saved, sidebar mode toggle decoupled from defaultMode).
- main moved past slice A's HEAD twice during the session — pulled
  to `7c6702b` before kicking off; PR #74 already opened.

## What changed (as shipped)

### Schema + migration

- **`packages/db/src/schema/core.ts`** — new `tenantSettings` table
  + `TenantPreferences` JSONB type. One row per tenant, FK to
  `tenants.id ON DELETE cascade`, `tenant_id` is the PK so each
  tenant has at most one settings row. Future preference keys
  (notifications, billing toggles, default timezone…) extend
  `TenantPreferences` **without a migration**: the column is
  typed wide at the DB layer and the narrow shape is enforced at
  the oRPC boundary via Zod, mirroring `tenants.theme`.
- **`packages/db/drizzle/0004_striped_puff_adder.sql`** —
  auto-generated. CREATE TABLE + FK; `defaults '{}'::jsonb` for
  `preferences` so `get` on a freshly-inserted row reads the
  empty object cleanly.

### oRPC

- **`packages/orpc/src/routers/tenant-settings.ts`** (new) —
  `get` (auto-creates default row on first call; idempotent) +
  `update` (accepts a `Partial<TenantPreferences>` patch and
  merges with the existing JSONB so flipping one preference
  doesn't clobber others). Both `tenantProcedure`-scoped. Calls
  `bustTenantCaches` for symmetry with the rest of the routers.
- **`packages/orpc/src/routers/tenants.ts`** — `bustTenantCaches`
  promoted from private to exported (one-line change). New
  router consumes it; existing duplicates in `tenantModules`,
  `admin`, `pages` left as-is. Cross-router refactor still
  deferred per the kickoff.
- **`packages/orpc/src/router-core.ts`** — registers
  `tenantSettings: tenantSettingsRouter`. Types auto-flow to the
  client through the `CoreRouter` export.

### Chrome theme emission — at `dashboard/layout.tsx`, NOT `(shell)`

- **`apps/web/app/(platform)/dashboard/layout.tsx`** — reads
  `tenantSettings.get` via a tenant-scoped server caller; if
  `preferences.dashboardChromeTheme === true`, emits two
  `serializeThemeToCss` calls concatenated:
  - `{ scope: ':root', mode: 'light-only' }` →
    `:root { …light-vars }`
  - `{ scope: '.dark', mode: 'dark-only' }` →
    `.dark { …dark-vars }`

  Plus a `<link rel="stylesheet">` for the tenant's Google Fonts
  via the same `extractFontFamilies + googleFontsHref` pair the
  public layout uses. Combined with slice A's `<html>.dark`
  toggle, the chrome flips between the tenant's light and dark
  variants.

- **`apps/web/app/(platform)/dashboard/(shell)/layout.tsx`** —
  reverted to its pre-slice-B shape; the chrome emit is no
  longer here. Why: the page builder lives at
  `pages/[pageId]/*` which is **outside** the `(shell)` route
  group. User reported on first verification that the page
  builder didn't pick up the theme. Lifting the emit to
  `dashboard/layout.tsx` (parent of both `(shell)` and the
  full-viewport page builder) covers every dashboard surface.

### Settings page

- **`apps/web/app/(platform)/dashboard/(shell)/settings/page.tsx`**
  — adds a "Theme on dashboard" section. Computes
  `hasThemeOverrides(theme)` server-side from
  `theme.vars.{light,dark}`; passes the negation as
  `showNoThemeWarning` to the toggle component.
- **`apps/web/app/(platform)/dashboard/(shell)/settings/_components/dashboard-theme-toggle.tsx`**
  (new) — client form. Optimistic local state +
  `useTransition` + `commitTenantPreferences` server action +
  `router.refresh()` on success. Renders a warning row with a
  link to `/dashboard/theme` when enabled but no overrides
  exist. Reverts the optimistic state on error.
- **`apps/web/app/(platform)/dashboard/(shell)/settings/_actions.ts`**
  (new) — generic `commitTenantPreferences` server action.
  Forwards the partial patch to `tenantSettings.update`.
  `revalidatePath('/dashboard', 'layout')` so the chrome's
  `<style>` tag at `dashboard/layout.tsx` re-runs immediately.
  Result-shape mirrors the theme editor's `commitTheme`.
  Designed as the **only** action this page needs as new
  preference keys are added.

### Sidebar primitive cleanup

- **`packages/ui/src/components/sidebar-mode-toggle.tsx`** (new)
  — moved from `apps/web/.../mode-toggle.tsx` per user redirect
  ("if yes, move it to packages/ui"). Renamed to
  `<SidebarModeToggle>` because it's a sidebar-aware primitive
  (depends on `useSidebar()`, hides when collapsed). Wraps the
  generic `<ToggleTheme>` from slice A.
- **`apps/web/app/(platform)/dashboard/_components/mode-toggle.tsx`**
  — deleted.
- **`apps/web/app/(platform)/dashboard/_components/app-sidebar.tsx`**
  — imports `<SidebarModeToggle>` from `@modules-fm/ui` instead.

### Docs

- **`apps/docs/content/docs/theme.mdx`** — §1 bullet 3 rewritten
  ("NOT themed by default; tenants may opt in"). §6 surfaces
  table gains a row for "Dashboard chrome (opt-in)" and the
  paragraph after it explains the cascade interaction with
  scoped previews.
- (Architecture.mdx update deferred — slice scope kept tight
  per workstream convention; the schema list is generic enough
  that the new table doesn't need a doc-level callout. Can be
  added in a tail-up doc-drift PR.)

## Verification (in `pnpm dev` at viewport 1280×800)

1. `pnpm install`, `pnpm typecheck` 13/13 green at every step.
2. `pnpm -F @modules-fm/db db:generate` → migration `0004_*.sql`
   produced (CREATE TABLE + FK, no surprises).
3. `pnpm -F @modules-fm/db db:migrate` → applied cleanly.
4. Logged in. Hit `/dashboard/settings` → new "Theme on
   dashboard" section visible. Switch reflects saved state from
   `tenant_settings` (auto-created row).
5. Toggled ON. Server action returned ok; `router.refresh()`
   fired; chrome **flipped** to the tenant's saved palette
   (purple/pink in the demo seed). All sidebar / header /
   settings card backgrounds + primary controls themed.
   Confirmed via DOM inspection: `<style>` tag with
   `--primary` rule present + Google Fonts `<link>` for
   Poppins / DM Sans / Playfair / Space Mono / Quicksand.
6. Slice A's mode toggle still works — flipping Light ↔ Dark
   ↔ System swaps `<html>.className` between `light` and
   `dark`, and the chrome's two-block CSS responds correctly.
7. **Page builder route fix verified.** Navigated to
   `/dashboard/pages/<id>` (outside `(shell)`). Two style tags
   with `--primary` present: one from `dashboard/layout.tsx`
   (the chrome emit) + one from the canvas's
   `[data-theme-preview]` scope. Chrome (top bar, palette,
   inspector) is themed in the tenant's palette; canvas blocks
   render correctly inside the scoped preview wrapper.
   Screenshot captured.
8. Theme editor at `/dashboard/theme` — inline preview's mode
   switcher remains decoupled from the dashboard mode (verified
   via the same DOM-inspection path used in slice A's update_02).

## Decisions made (as executed)

- **Generic `preferences` JSONB instead of typed columns**, per
  user redirect mid-plan. Pays off immediately: the server
  action is a generic `commitTenantPreferences` rather than a
  setting-specific one. Future preferences extend
  `TenantPreferences` + the Zod patch schema; no new action,
  no new client form template.
- **Lifted chrome emit from `(shell)/layout.tsx` to
  `dashboard/layout.tsx`** mid-implementation after the user
  reported the page builder route was unaffected. The page
  builder lives outside `(shell)` to keep its full-viewport
  layout independent of the sidebar; lifting the emit one
  layer covers both. Settings page still calls
  `tenantSettings.get` for its own form state (no shared
  prop drilling needed — both server components instantiate
  the scoped caller independently, which is fine for read-only
  paths).
- **`bustTenantCaches` exported, not duplicated.** One-line
  change to the existing private function. Minimal scope
  expansion vs. adding a fifth duplicate.
- **`SidebarModeToggle` lives in `packages/ui`**, not
  `apps/web`, per user redirect. The component is dashboard-
  agnostic — it works in any sidebar that mounts
  `<SidebarProvider>` and a `<ThemeProvider>` upstream.
- **Optimistic state + revert-on-failure** for the toggle. The
  user's intent is to flip the switch and see the chrome
  change; surfacing pending UI for a fast DB write would feel
  laggy.
- **Architecture doc not updated this slice.** §3's schema
  list is generic-enough that the new table doesn't need a
  doc-level callout. Tail-up doc-drift PR can grab it.

## Follow-up: theme save → chrome update (landed)

Added `revalidatePath('/dashboard', 'layout')` to
`apps/web/app/(platform)/dashboard/(shell)/theme/_actions.ts`'s
`commitTheme`. Slice B introduced the asymmetry — with the chrome
toggle ON, saving a theme would leave the chrome on the previous
palette until the user navigated away. One-line fix; zero
effective cost because `dashboard/layout.tsx` doesn't use
`unstable_cache`.

## Open questions / blockers

- **The chrome emit happens for every dashboard request even
  when the toggle is off** (the read still occurs to know to
  skip emitting). Current cost is one extra DB read per render
  via `tenantSettings.get`. Acceptable for v1; can be cached
  per-tenant via `unstable_cache` later if it becomes a hot
  path. **No measurement signals this is needed** — flagged
  for posterity, not action.

## State

complete — committed locally on the slice B branch. Ready to push
+ PR (stacked on PR #74).

## For the next session

Slice C (scope-only doc for visitor-toggleable mode on tenant
sites) is the only remaining workstream item. Lives at
`update_04.md` here when ready. No code; just a scoping document.

If slice B's PR feedback asks to extract the duplicated
`bustTenantCaches` helpers (now five copies if you count this
slice's `import { bustTenantCaches } from './tenants'`), that's
the deferred refactor named in the theme-editor kickoff — not
this slice's scope.
