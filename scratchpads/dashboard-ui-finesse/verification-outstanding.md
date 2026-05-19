# dashboard-ui-finesse — verification outstanding

Live-stack checks owed on each open PR in this workstream.

## PR #84 — Slice A nav-modes + Slice B modules redesign (`dashboard-ui-finesse-nav-modes`)

> Both slices ship in the same PR per the user's preference (avoid
> branch context-switching while iterating).

### Slice A — nav-modes

**Done locally**

- `pnpm typecheck` (full repo) — clean across 13 packages.
- `pnpm lint` — only `@modules-fm/docs` declares a `lint` script;
  apps/web has no eslint config to run. Nothing flagged.
- `pnpm dev` — Next.js (Turbopack) ready in 6.7s, middleware
  compiled clean, no startup errors. Did NOT load any dashboard
  routes; pure boot smoke.

**Owed before merge**

- Sign in with the dev test user, hit `/dashboard/settings` →
  expect a new "Navigation" section below "Theme on dashboard"
  with a Sidebar/Dock radio. Default is Sidebar.
- Flip to Dock → expect server action to run, optimistic radio
  to flip, `router.refresh()` to re-render the (shell)/layout
  with `<DashboardDockChrome>`. Sidebar should disappear; a
  floating dock should appear at bottom-centre with 6 nav cells
  (+ Admin if `isPlatformAdmin`).
- Click each dock cell → expect `router.push(item.href)` to
  navigate; the spotlight ambience should spring to the active
  cell.
- Hover the dock → expect the spotlight gradient to follow the
  cursor; on mouseleave, spring back to the active cell.
- Open `<DockUtilityPopover>` (the right-side `MoreHorizontal`
  button) → expect email, View Site (opens new tab to the
  tenant's public site), Admin link (gated), Sign out.
- Toggle `<ToggleTheme>` inside the dock → expect `<html>.dark`
  to flip and survive route navigation. Same primitive as in
  the sidebar variant; should "just work".
- Resize to `< sm` → expect cell labels to hide, leaving icons
  only. Popover + ToggleTheme remain operable.
- Flip back to Sidebar in `/dashboard/settings` → expect the
  pre-PR sidebar chrome to return identically (no regression in
  brand header, View Site link, badges, footer toggles, email
  row, sign out).
- Test multi-operator scenario: log in as a second tenant
  member → navMode is shared (per-tenant storage). Confirm both
  operators see the same chrome.

**Caveats / known limitations**

- Dark-mode visual quality of the dock relies on `dock.css` —
  the four utility classes (`spotlight-nav-bg`, `glass-border`,
  `spotlight-nav-shadow`) were inlined manually based on the
  upstream vengenceui design rather than imported from a
  registry, so the look may diverge slightly from the demo.
  Tune in a follow-up if visual feedback says so.
- The dock variant has **no top header**. Pages that relied on
  `ShellHeader`'s sticky-top affordance will lose it in dock
  mode. The pages I checked (modules, settings, theme editor)
  all render their own headers inside the `<main>` body so
  this is fine, but a thorough audit is owed.
- The `tenantSettings.get()` call now happens twice on every
  dashboard navigation: once in `dashboard/layout.tsx` (for the
  chrome theme opt-in) and once in `(shell)/layout.tsx` (for
  the navMode). Cheap, cached at the DB layer, but threading
  the data down via headers/context is a future micro-opt.

### Slice B — modules page redesign

**Done locally**

- `pnpm typecheck` (full repo) — clean across 13 packages after
  Slice B's manifest field + Skiper component imports.
- `pnpm dev` (apps/web on port 3010) — Turbopack ready in 1.8s,
  middleware compiled clean, no startup errors. Did NOT load
  `/dashboard/modules` to validate the gallery interactions.

**Owed before merge**

- Hit `/dashboard/modules` at desktop width (≥ 1024px) — expect
  the horizontal hover-expand gallery (Skiper52-derived) with
  cards collapsed to narrow strips and the active card animated
  wide. Hover should advance the active card; click also
  selects.
- Each active card should overlay actions top-right (Manage +
  Disable for enabled, Enable for disabled-but-active,
  Unavailable pill for deprecated/hidden/missing-from-catalog).
- Resize to tablet (~900px) — expect Skiper53 vertical layout;
  cards stack and expand on hover/touch.
- Resize to mobile (~600px) — expect Swiper carousel
  (Skiper48-derived) with one card centred and stack effect on
  the sides. Footer below the swiper should reflect the active
  card's actions.
- Click Enable / Disable on a card → `revalidatePath` should
  refresh the page; card state flips. Manage link goes to
  `/dashboard/modules/<slug>`.
- Manifests without `previewImage` should fall back to picsum
  imagery (e.g. for `hero` and `shows`). Confirm picsum URLs
  load (no CSP / network blockers).
- Add a `previewImage: '/modules/foo.png'` to a manifest, drop
  the asset under `apps/web/public/modules/foo.png`, reload —
  curated image should override the picsum fallback.

**Caveats / known limitations**

- The Swiper carousel hard-codes `h-[420px] w-[280px]` from the
  upstream Skiper48. May want to tune for the dashboard's actual
  modules surface (which is wider than the demo viewport).
- Picsum.photos serves placeholder imagery — fine for dev/demo,
  but production should ship curated `previewImage` assets per
  module. The fallback is intentionally noisy (different photo
  per slug) so it's obviously a placeholder.
- The breakpoint dispatcher's UA seed treats anything non-mobile
  as desktop. Tablet UAs may briefly render the desktop variant
  on first paint before `matchMedia` corrects on mount. The
  framer-motion entry fade absorbs the transition visually.
- The horizontal expand-on-hover scrolls horizontally on
  overflow (`overflow-x-auto`). With the current 6 modules
  (hero + shows) it doesn't trigger; will once the catalog
  grows.
- Skiper48 `effect="cards"` requires `loop` to be enabled with
  ≥ 3 slides for the loop to work cleanly. Guarded by
  `loop={rows.length > 2}` so two-module setups get a non-loop
  carousel.
