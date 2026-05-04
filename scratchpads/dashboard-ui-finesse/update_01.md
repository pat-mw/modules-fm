# update_01 — dashboard nav modes (sidebar/dock) + modules page redesign

## Goal

Two coordinated UI improvements to the signed-in dashboard, kicked off
as a new workstream because both touch the dashboard chrome and the
canonical `/dashboard/modules` surface that the rest of the app
revolves around. They're separable enough to ship in two slices but
share enough scaffolding (theme system for the dock toggle, breakpoint
helpers for the modules redesign) to plan together.

### Slice A — extensible dashboard nav modes

Today the dashboard chrome is the shadcn `Sidebar` primitive only
([apps/web/app/(platform)/dashboard/(shell)/layout.tsx](apps/web/app/(platform)/dashboard/(shell)/layout.tsx),
[apps/web/app/(platform)/dashboard/_components/app-sidebar.tsx](apps/web/app/(platform)/dashboard/_components/app-sidebar.tsx)).
We want to:

1. Introduce a **navigation view-mode** preference with values
   `sidebar` (the current treatment) and `dock` (a floating spotlight
   navbar at the bottom of the viewport). The shape must be extensible
   — a `NavViewMode` union/enum that's easy to add `topbar`, `command`,
   etc. to later.
2. Surface the choice in `/dashboard/settings` as a labeled control,
   not buried in a dropdown.
3. Have the `(shell)` layout read the preference on the server and
   render the matching chrome — same data feeding both modes so they
   stay in sync without code duplication.
4. The dock variant uses the **vengenceui Spotlight Navbar**
   (<https://www.vengenceui.com/docs/spotlight-navbar>) and embeds a
   theme toggle. The toggle is the **Skiper26 View Transitions
   button** we shipped in `feat/marketing-landing` — adapted, not
   re-imported, because the marketing version is wired to a
   marketing-only context.

### Slice B — modules page redesign

[`/dashboard/modules`](apps/web/app/(platform)/dashboard/(shell)/modules/page.tsx)
is the central surface — the entire app is "modules first" — but it's
currently a plain `<ul>` of bordered rows. We want a treatment that
matches the importance:

- **Desktop (≥ md)** — Skiper52 horizontal expand-on-hover gallery
  (<https://skiper-ui.com/v1/skiper52>): the modules render as cards
  in a horizontal stack that fills the page width and reacts to mouse
  hover, expanding the focused card.
- **Tablet (sm–md)** — Skiper53 vertical variant (companion component
  Skiper UI ships alongside skiper52). Same interaction model, vertical
  axis, so the cards remain large enough to hit on touch.
- **Mobile (< sm)** — Skiper48 swipeable card carousel
  (<https://skiper-ui.com/v1/skiper48>) — no hover affordance on
  mobile, swiping is the canonical gesture.

The enable/disable + manage actions still need to be reachable from
each card. The list of available modules is unchanged (read from
`MODULE_REGISTRY` joined with `tenantModules.list/catalog`).

## Entry state

- Branch cut from `feat/marketing-landing` (PR #82, currently stacked
  on `feat/mermaid-docs` PR #79). All marketing/Skiper26/CrowdCanvas
  scaffolding is therefore already present and can be cherry-referenced
  rather than rebuilt.
- `framer-motion` and `gsap` are in `apps/web` deps. `next-themes` is
  **not** in `apps/web` (it's only in `apps/docs`). The shadcn registry
  for `@skiper-ui` is already in `apps/web/components.json`; vengenceui
  has its own registry URL we'll add the same way.
- The dashboard has **no theme provider today** — the previous one
  was reverted to `main` between scratchpads (the deleted
  `dashboard-theme-updates/` workstream and `packages/ui/theme-provider.tsx`
  removal we saw in `main..feat/mermaid-docs`). We're adding one as
  part of slice A, scoped to `(dashboard)`, not a global flip.
- `tenants.theme` is a typed `TenantTheme` jsonb (light/dark var maps
  + defaultMode). There is **no general-purpose `tenants.settings`
  jsonb** despite the user's expectation — see the open question
  below.
- `tenants.update` oRPC procedure is declared but throws
  `notImplemented`
  ([packages/orpc/src/routers/tenants.ts:230](packages/orpc/src/routers/tenants.ts)).

## Surface map

### Slice A — view-mode preference + dock nav

#### A1. Persistence layer

**Recommended path: cookie, not DB** (per-user, not per-tenant).

The `(shell)` layout already reads a cookie-backed preference for
sidebar collapse state (`sidebar_state`,
[layout.tsx:45](apps/web/app/(platform)/dashboard/(shell)/layout.tsx)).
A nav-mode preference is the same kind of preference: scoped to the
viewer, not the tenant. Two artists collaborating on the same tenant
should be able to independently prefer sidebar or dock.

- **New cookie**: `dashboard_nav_mode` with value `"sidebar" | "dock"`,
  default `"sidebar"`.
- **Server read**: in `(shell)/layout.tsx`, alongside the existing
  `sidebar_state` read.
- **Client write**: tiny server action that calls `cookies().set(...)`
  and triggers `revalidatePath('/dashboard', 'layout')` so the chrome
  flips on the next render.

This avoids a migration entirely and matches the user's "should not
require a db migration" constraint while sidestepping the fact that
no `tenants.settings` jsonb actually exists. **See open question #1
if the user genuinely wants tenant-scoped storage instead.**

To make adding future modes (`topbar`, `command`, …) cheap, define:

```ts
// apps/web/app/(platform)/dashboard/_lib/nav-mode.ts
export const NAV_MODES = ['sidebar', 'dock'] as const;
export type NavMode = (typeof NAV_MODES)[number];
export const DEFAULT_NAV_MODE: NavMode = 'sidebar';
export function parseNavMode(raw: string | undefined): NavMode {
  return (NAV_MODES as readonly string[]).includes(raw ?? '')
    ? (raw as NavMode)
    : DEFAULT_NAV_MODE;
}
```

Adding a future mode is then: append to `NAV_MODES`, render a new
branch in the chrome dispatcher.

#### A2. Settings page UI

[apps/web/app/(platform)/dashboard/(shell)/settings/page.tsx](apps/web/app/(platform)/dashboard/(shell)/settings/page.tsx)
gains a "Preferences" section above or below the existing Account/Tenant
read-only blocks:

- A `<RadioGroup>` (shadcn) with one radio per `NAV_MODES` entry.
  Server-renders with the current cookie value pre-selected; on change
  posts to a `setNavModeAction` server action.
- A short helper sentence ("Dock places navigation as a floating
  toolbar at the bottom of the viewport. Sidebar is the default.").

Because it's a server action, no client state library required.

#### A3. Mode-aware shell layout

Refactor `(shell)/layout.tsx` to dispatch to a per-mode chrome
component rather than always rendering `<SidebarProvider>` +
`<AppSidebar>`. The existing data fetch (tenant, module count, admin
flag, user email) stays where it is — both modes consume the **same
props shape**, so we extract a `DashboardChromeProps` type and pass
identical data to either variant:

```tsx
const chromeProps: DashboardChromeProps = {
  tenant: first ? { slug, name, primaryDomain } : null,
  userEmail: user?.email ?? null,
  isPlatformAdmin: whoami?.isPlatformAdmin ?? false,
  moduleCount,
  defaultSidebarOpen,
};

return navMode === 'dock'
  ? <DashboardDockChrome {...chromeProps}>{children}</DashboardDockChrome>
  : <DashboardSidebarChrome {...chromeProps}>{children}</DashboardSidebarChrome>;
```

`DashboardSidebarChrome` is a thin extraction of today's
`<SidebarProvider><AppSidebar/><SidebarInset>…</SidebarInset></SidebarProvider>`
tree. `DashboardDockChrome` is new (A4).

#### A4. Dock chrome — vengenceui Spotlight Navbar

Component install (manual, because `npx shadcn add` writes into
`packages/ui/components` per the marketing-landing update_02 finding):

1. `npx shadcn add "https://www.vengenceui.com/r/spotlight-navbar.json"`
   from repo root and **expect** it to land in `packages/ui/components/ui/`.
2. Move the file to
   `apps/web/app/(platform)/dashboard/_components/spotlight-navbar.tsx`
   and revert the `packages/ui/package.json` + `pnpm-lock.yaml` deltas
   the CLI introduced. `framer-motion` is already a dep of `apps/web`.
3. Inline the `glass-border` / `spotlight-nav-bg` / `spotlight-nav-shadow`
   utility classes into a new
   `apps/web/app/(platform)/dashboard/_components/dock.css` (or into a
   scoped block in `globals.css` keyed off a `.dashboard-dock` ancestor
   so it doesn't leak into other surfaces).
4. Map the existing `ITEMS` array from `app-sidebar.tsx` into the
   `NavItem[]` shape Spotlight expects (label + icon + onClick → router
   push). Extract `ITEMS` to a shared constant in `_components/nav-items.ts`
   so both the sidebar and dock consume the same source of truth.

Layout for the dock variant:

```tsx
// (shell)/_components/dashboard-dock-chrome.tsx
return (
  <div className="dashboard-dock relative flex h-svh flex-col overflow-hidden">
    <ShellHeader />
    <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
      {children}
    </main>
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center">
      <div className="pointer-events-auto">
        <SpotlightNavbar
          items={navItems}
          defaultActiveIndex={activeIndex}
          onItemClick={…}
        />
        <DashboardThemeToggle />
      </div>
    </div>
  </div>
);
```

The View Site link, admin link, sign-out, and user email don't fit
inside a 5-cell spotlight navbar. **Plan**: surface them in a small
overflow popover anchored to the dock (e.g. an avatar/menu button on
the right of the dock). See open question #4.

#### A5. Theme toggle for the dock

The marketing skiper-toggle
([apps/web/app/(platform)/(marketing)/_components/skiper-toggle.tsx](apps/web/app/(platform)/(marketing)/_components/skiper-toggle.tsx))
is wired to `useMarketingTheme` from `marketing-shell`. We need a
dashboard equivalent.

Two sub-decisions:

- **Theme system**: dashboard currently has none. Simplest
  introduction is `next-themes` mounted in a new
  `apps/web/app/(platform)/dashboard/_components/dashboard-theme-provider.tsx`
  scoped to the `(platform)/dashboard` segment, defaulting to `light`,
  `attribute="class"` so shadcn's `dark:` variants flip correctly.
  Costs: pulling `next-themes` into `apps/web` deps (it's already in
  `apps/docs`, so familiar).
- **Toggle component**: fork the marketing skiper-toggle into
  `apps/web/app/(platform)/dashboard/_components/dashboard-theme-toggle.tsx`,
  swap `useMarketingTheme` for `useTheme` from `next-themes`, and
  rewrite the View Transitions selectors from
  `[data-mfm-theme='dark']` → `.dark`. Keep the same
  `variant="circle" start="top-right"` defaults — the dock sits at
  the bottom so we can revisit the start origin during implementation.

Important: the toggle must **only** flip the dashboard's classlist,
not leak into `(marketing)`. With `next-themes` `attribute="class"`,
the `dark` class lands on `<html>` — same as the marketing-shell's
mirror trick. The marketing shell already removes its own
`data-mfm-theme` on unmount, so navigating dashboard ↔ marketing
won't conflict, but we should verify both directions.

### Slice B — modules page redesign

#### B1. Breakpoint dispatch

A small client wrapper picks the renderer:

```tsx
// modules/_components/modules-display.tsx
'use client';
const renderer = useBreakpoint(); // 'mobile' | 'tablet' | 'desktop'
return renderer === 'mobile'
  ? <ModulesCarousel rows={…} />
  : renderer === 'tablet'
    ? <ModulesExpandVertical rows={…} />
    : <ModulesExpandHorizontal rows={…} />;
```

`useBreakpoint` is a tiny window-matchMedia hook (`<768px = mobile`,
`768–1024 = tablet`, `≥1024 = desktop` — match the existing tailwind
md/lg breakpoints). To avoid a hydration flash, render the desktop
variant on the server and let the hook narrow on mount. Or more
robustly: read the UA hint via `userAgent()` from `next/headers` for
the initial guess; the client hook corrects on resize.

#### B2/B3/B4. Skiper components install

Same manual-install routine as A4 — expect `packages/ui` writes,
move the files into
`apps/web/app/(platform)/dashboard/(shell)/modules/_components/`,
revert the package-level deltas. Skiper48 also needs `swiper`, which
must be added to `apps/web/package.json`, **not** `packages/ui`.

Files we expect:

- `_components/modules-expand-horizontal.tsx` — wraps Skiper52's
  `HoverExpand_001`.
- `_components/modules-expand-vertical.tsx` — wraps Skiper53 (vertical
  companion).
- `_components/modules-carousel.tsx` — wraps Skiper48's `Carousel_002`.

#### B5. Module → card data adapter

Skiper52/53/48 all want `images: { src; alt; code }[]` (or `src; alt`
for the carousel). The module registry doesn't include preview
imagery today. Three implementation options:

a. **Optional `previewImage` field on each manifest** (preferred).
   Add `previewImage?: string` to the module manifest type in
   `packages/modules/`, document that it should be a `/modules/<slug>.png`
   under `apps/web/public/`. Modules without one fall back to a
   generated placeholder card (CSS gradient + module initial).
b. Generate previews via the theme — e.g. a per-module SVG built from
   the manifest name + category color. Cheap, no asset pipeline.
c. Hold the redesign on Slice A only and ship Slice B in a follow-up
   once we have curated preview imagery.

Recommended: (a) with a typed CSS-gradient fallback so we can ship
without waiting on assets and progressively add real images. **See
open question #3.**

#### B6. Card actions

Skiper52/53 are gallery-style hover components — they don't surface
buttons natively. For the enable/disable/manage actions we'll overlay
a small action group on each card:

- Enabled: "Manage →" link + "Disable" button.
- Disabled (catalog active): "Enable" button.
- Disabled (catalog deprecated/hidden/missing): "Unavailable" pill.

These overlay top-right of the card with backdrop-blur so they read
on any image. The `disableModule` / `enableModule` server actions
([modules/_actions.ts](apps/web/app/(platform)/dashboard/(shell)/modules/_actions.ts))
stay unchanged.

For the carousel, actions render in a fixed footer below the swiper
viewport so they don't get caught by the swipe gesture.

## Decisions made (provisional — confirm before implementing)

- **Per-user cookie for nav mode.** Matches the existing `sidebar_state`
  precedent and avoids a migration. If the user wants per-tenant
  storage, we'd need either a new `tenants.settings` jsonb column or
  to reuse `tenants.theme` semantically (poor fit — theme is typed).
- **`next-themes` for the dashboard theme provider.** Lowest-friction
  way to introduce dark mode to the dashboard; we already use it in
  `apps/docs`. The marketing surface keeps its bespoke
  `data-mfm-theme` system because its tokens are isolated.
- **Manual install for shadcn-registered components.** Expect every
  `npx shadcn add` to land in `packages/ui` and move it manually,
  per `feat/marketing-landing` `update_02.md` finding.
- **Fork, don't share, the skiper-toggle.** The dashboard fork talks
  to `next-themes`; the marketing one keeps its own context. Sharing
  them would couple two unrelated theme stories.
- **Slices ship as separate PRs.** Slice A (`update_02`) and Slice B
  (`update_03`) each get their own stacked PR off this planning
  branch. Lets review focus on one chrome change at a time.

## Open questions / blockers

1. **Storage for nav mode.** User's brief says "tenant Setting … the
   tenant settings db is already dynamic." There is no
   `tenants.settings` jsonb today; only the typed `tenants.theme`.
   Recommended path is a per-user cookie (per A1 above). **Confirm**:
   cookie OK, or should we add a tenant-level jsonb?
2. **Dashboard dark mode scope.** Adding `next-themes` to the
   dashboard means we need to audit shadcn primitives + custom
   dashboard components for `dark:` variant correctness. Several
   dashboard surfaces (theme editor, page builder, modules list) were
   built light-only. **Confirm**: ship the dock toggle now and accept
   that some dashboard chrome may look off in dark, fix in a follow-up
   pass — or block dock theme toggle until dark-mode audit lands?
3. **Module preview imagery.** Manifests have no images today.
   Recommended path adds `previewImage?: string` to the module
   manifest with a generated-gradient fallback. **Confirm**.
4. **Dock overflow.** Spotlight navbar is 5–6 nav cells. Today's
   sidebar surfaces: Overview, Pages, Modules (badge), Domains, Theme,
   Settings + Admin (conditional) + View Site + email + Sign out. The
   nav itself is 6 cells (7 with admin). View Site, Sign out, email
   need a separate affordance. **Confirm**: avatar/menu popover
   anchored to the dock?
5. **Module card asset for the hero modules.** `hero` is the only
   shipped real module. We'll need at least one representative
   preview asset to validate the redesign visually before merging
   Slice B.
6. **Mobile dock?** Spotlight navbar is fixed-width and may clip on
   narrow viewports. **Confirm**: dock falls back to sidebar (i.e.
   off-canvas Sheet via shadcn) on `< sm`, or do we shrink the dock?

## State

`plan` — awaiting user confirmation on the open questions before
opening implementation slices.

## Slice plan

| update | branch (off this) | scope |
|---|---|---|
| `update_02` | `dashboard-ui-finesse/nav-modes` | A1–A5: cookie + setting + chrome dispatcher + dock + theme toggle. Stacked PR off this planning branch. |
| `update_03` | `dashboard-ui-finesse/modules-redesign` | B1–B6: breakpoint dispatch + Skiper52/53/48 + manifest preview field + card actions overlay. Stacked PR off `update_02` so it inherits the new theme provider for hover-state contrast tuning. |

## For the next session

This update is the **plan**, not execution. The next session should
start by reading the user's responses to the six open questions (look
in PR #83 review comments / latest user message in the conversation),
then create `update_02.md` describing the actual nav-mode slice plan
once decisions are locked.

When implementing, the marketing-landing workstream's
`update_02.md` is the canonical reference for the
"shadcn-add-writes-to-the-wrong-package" workaround. Don't
re-discover it. Read once, follow the manual move + revert routine.

The marketing skiper-toggle source is a complete, working View
Transitions implementation — copy it, swap the theme source, rewrite
the dark selector. Don't try to re-derive from the upstream
`@skiper-ui/skiper26` registry; the upstream pulls a `next-themes`
runtime dep and embeds an unwanted demo wrapper that we already
trimmed once.
