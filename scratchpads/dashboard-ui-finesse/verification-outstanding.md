# dashboard-ui-finesse — verification outstanding

Live-stack checks owed on each open PR in this workstream.

## PR #84 — Slice A nav-modes (`dashboard-ui-finesse-nav-modes`)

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
