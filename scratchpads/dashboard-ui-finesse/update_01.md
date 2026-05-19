# update_01 — dashboard nav modes (sidebar/dock) + modules page redesign

## Goal

Two coordinated UI improvements to the signed-in dashboard, kicked off
as a new workstream because both touch the dashboard chrome and the
canonical `/dashboard/modules` surface that the rest of the app
revolves around. They're separable enough to ship in two slices but
share enough scaffolding (nav-mode dispatch, breakpoint helpers for
the modules redesign) to plan together.

> **Errata — 2026-05-04 (post-rebase).** The first draft of this
> document assumed the dashboard had no theme provider, no
> `tenants.settings` jsonb, and that the dock toggle would need to
> fork the marketing skiper-toggle. Five PRs (#74–#78, the
> `dashboard-theme-updates` workstream) merged to `main` between the
> draft and this amendment, and rebasing both `feat/marketing-landing`
> (#82) and this branch onto the new `main` made most of that work
> redundant. Sections below have been updated; struck assumptions are
> annotated **(superseded)**.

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
   alongside the existing "Theme on dashboard" chrome opt-in switch
   (the section that ships `<DashboardThemeToggle>` today).
3. Have the `(shell)` layout read the preference on the server and
   render the matching chrome — same data feeding both modes so they
   stay in sync without code duplication.
4. The dock variant uses the **vengenceui Spotlight Navbar**
   (<https://www.vengenceui.com/docs/spotlight-navbar>) and embeds a
   theme toggle. The toggle is the existing `<ToggleTheme>` primitive
   already shipped in `packages/ui` (the 3-state system/light/dark
   radio wired to `next-themes`) — **reused, not forked**.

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

## Entry state (post-rebase)

- Branch cut from `feat/marketing-landing` (PR #82). After the rebase
  detailed below, both `feat/marketing-landing` and this branch are
  current with `origin/main`.
- The `dashboard-theme-updates` workstream landed on `main`:
  - `packages/ui/components/theme-provider.tsx` — `next-themes`
    wrapper.
  - `packages/ui/components/toggle-theme.tsx` — animated 3-state
    system/light/dark radio. **Already in the dashboard sidebar
    footer** via `<SidebarModeToggle>`.
  - `packages/ui/components/sidebar-mode-toggle.tsx` — sidebar-aware
    wrapper that hides the toggle when the sidebar is icon-collapsed.
  - `packages/orpc/src/routers/tenant-settings.ts` —
    `tenantSettingsRouter` with `get` / `update` over a `tenant_settings`
    table. The `preferences` JSONB is typed as `TenantPreferences` in
    `packages/db/src/schema/core.ts` and is **migration-free
    extensible** — adding a new key is a one-line union extension plus
    a `.optional()` line in the Zod patch schema.
  - `apps/web/app/(platform)/dashboard/(shell)/settings/_components/dashboard-theme-toggle.tsx`
    — settings-page Switch for the per-tenant chrome opt-in. **The name
    `DashboardThemeToggle` is taken** — for the dock theme-mode toggle,
    use the existing `<ToggleTheme>` directly (or a thin
    `DockModeToggle` wrapper if more layout chrome is needed).
  - `apps/web/app/(platform)/dashboard/layout.tsx` injects per-tenant
    chrome CSS via `<style>` when `dashboardChromeTheme` is enabled,
    keyed off `:root` (light) and `.dark`.
- `apps/web/app/providers.tsx` mounts `<ThemeProvider attribute="class"
  defaultTheme="system">` at the **app root** — so `next-themes` is
  global, not dashboard-scoped. The `dark` class lands on `<html>`
  for both marketing and dashboard. Marketing's own `data-mfm-theme`
  system is independent of shadcn `dark:` variants and the two
  coexist.
- `framer-motion` and `gsap` are in `apps/web` deps. **`next-themes`
  is now in scope for `apps/web` via `packages/ui`** — `<ToggleTheme>`
  imports it directly; nothing extra to install for Slice A.
- `tenants.theme` is a typed `TenantTheme` jsonb (light/dark var maps
  + defaultMode). `tenants.update` oRPC procedure is still declared
  but throws `notImplemented`
  ([packages/orpc/src/routers/tenants.ts](packages/orpc/src/routers/tenants.ts)).
  Slice A doesn't need it — the new nav-mode preference goes through
  `tenantSettings.update`.

## Surface map

### Slice A — view-mode preference + dock nav

#### A1. Persistence layer — extend `TenantPreferences`

> **Decision:** per-tenant `tenantSettings.preferences.navMode`,
> NOT a cookie. Surfaces in `/dashboard/settings` next to the existing
> "Theme on dashboard" switch. This was open question #1 and is now
> locked.

Add to `packages/db/src/schema/core.ts`:

```ts
export type NavMode = 'sidebar' | 'dock';

export type TenantPreferences = {
  dashboardChromeTheme?: boolean;
  /**
   * Navigation chrome variant. `sidebar` is the shadcn Sidebar
   * primitive (default); `dock` is a floating Spotlight Navbar at
   * the bottom of the viewport. Per-tenant, not per-user — all
   * operators on a tenant share the choice.
   */
  navMode?: NavMode;
};
```

Mirror in `packages/orpc/src/routers/tenant-settings.ts`:

```ts
const tenantPreferencesPatchSchema = z.object({
  dashboardChromeTheme: z.boolean().optional(),
  navMode: z.enum(['sidebar', 'dock']).optional(),
});
```

The existing `update` handler already does a partial-merge; nothing
else to change in the router.

A small constants module pins the canonical list so adding future
modes (`topbar`, `command`, …) is trivial:

```ts
// apps/web/app/(platform)/dashboard/_lib/nav-mode.ts
export const NAV_MODES = ['sidebar', 'dock'] as const;
export type NavMode = (typeof NAV_MODES)[number];
export const DEFAULT_NAV_MODE: NavMode = 'sidebar';
```

(Re-export `NavMode` from `@modules-fm/db/schema/core` to keep one
source of truth — the local module just exposes the array literal +
default.)

#### A2. Settings page UI

[apps/web/app/(platform)/dashboard/(shell)/settings/page.tsx](apps/web/app/(platform)/dashboard/(shell)/settings/page.tsx)
gains a new section **adjacent to** the existing "Theme on dashboard"
section (the one rendering `<DashboardThemeToggle>`). Recommended
placement: directly above or below it, since both controls are
chrome-related preferences:

```tsx
{first ? (
  <section className="border-border/60 bg-card space-y-4 rounded-lg border p-6">
    <h2 className="text-sm font-medium">Navigation</h2>
    <NavModeSetting initial={tenantPrefs.navMode ?? 'sidebar'} />
  </section>
) : null}
```

`NavModeSetting` is a small client component:

- shadcn `<RadioGroup>` with one entry per `NAV_MODES` value.
- Server-rendered with the current preference pre-selected.
- On change, calls a `setNavModeAction` server action that wraps
  `tenantSettingsRouter.update({ preferences: { navMode } })` and then
  `revalidatePath('/dashboard', 'layout')` so the chrome flips on
  next render.
- Short helper sentence (e.g. "Dock places navigation as a floating
  toolbar at the bottom of the viewport. Sidebar is the default.").

The settings page already builds a tenant-scoped caller and reads
`tenantSettings.get()` once; surface `navMode` from the same payload
rather than refetching.

#### A3. Mode-aware shell layout

Refactor `(shell)/layout.tsx` to read the nav-mode and dispatch to a
per-mode chrome component, instead of always rendering
`<SidebarProvider>` + `<AppSidebar>`. Today's tenant fetch +
module-count + admin flag + user email stay in the layout — both modes
consume the **same props shape**, so we extract a
`DashboardChromeProps` type and pass identical data to either
variant:

```tsx
const navMode = parseNavMode(settings?.preferences?.navMode);
const chromeProps: DashboardChromeProps = {
  tenant,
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

The `(shell)/layout.tsx` already calls `tenantSettings.get()` from
the parent `dashboard/layout.tsx`; we either thread that payload
down via `headers()` (cheap; same caller-scoping pattern), or
re-call here. Re-call is simpler and the route is server-rendered
once per navigation; the JSONB fetch is trivial.

The nav items themselves — currently a literal `ITEMS` array in
[app-sidebar.tsx:53](apps/web/app/(platform)/dashboard/_components/app-sidebar.tsx)
— extract to `_components/nav-items.ts` so both the sidebar and dock
chrome render from the same source of truth.

#### A4. Dock chrome — vengenceui Spotlight Navbar

Component install (manual, because `npx shadcn add` writes into
`packages/ui/components/ui/` per the marketing-landing
`update_02.md` finding):

1. `npx shadcn add "https://www.vengenceui.com/r/spotlight-navbar.json"`
   from repo root and **expect** it to land in
   `packages/ui/components/ui/`.
2. Move the file to
   `apps/web/app/(platform)/dashboard/_components/spotlight-navbar.tsx`
   and revert the `packages/ui/package.json` + `pnpm-lock.yaml`
   deltas the CLI introduced. `framer-motion` is already a dep of
   `apps/web`.
3. Inline the registry's utility classes (e.g. `glass-border`,
   `spotlight-nav-bg`, `spotlight-nav-shadow`) into a new
   `apps/web/app/(platform)/dashboard/_components/dock.css` (or into
   a scoped block in `globals.css` keyed off a `.dashboard-dock`
   ancestor so they don't leak into other surfaces).
4. Map the extracted `NAV_ITEMS` (from A3) into the `NavItem[]` shape
   Spotlight expects (label + icon + onClick → `router.push`).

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
      <div className="pointer-events-auto flex items-center gap-2">
        <SpotlightNavbar
          items={navItems}
          defaultActiveIndex={activeIndex}
          onItemClick={…}
        />
        <DockUtilityPopover {…} />
        <ToggleTheme />
      </div>
    </div>
  </div>
);
```

`DockUtilityPopover` (A4 sub-decision, locked answer to open
question #4) is a shadcn `<Popover>` anchored to a small avatar/menu
button on the right of the dock cluster. Contents:

- User email (mono).
- "View site" external link (existing `viewSiteUrl` helper from
  `app-sidebar.tsx`).
- Admin link (gated on `isPlatformAdmin`).
- Sign-out form (reuse `signOutAction`).

Keeps the spotlight clean while the 6+ utility affordances still have
a home.

##### Mobile fallback (locked answer to open question #6)

Below `sm`, the dock renders **icons only** — labels hide, the
spotlight cell layout shrinks to icon-pitch. `lucide-react` icons
are already attached to every nav item in `NAV_ITEMS`, so no extra
asset work. This avoids the "fall back to sidebar Sheet" path and
keeps the dock identity at small viewports.

#### A5. Theme toggle for the dock — REUSE, don't fork

> Originally planned: fork the marketing skiper-toggle, introduce
> `next-themes` to apps/web, build a `DashboardThemeToggle`. **All
> superseded** — the dashboard already has `<ToggleTheme>` shipped
> in `packages/ui`, mounted in the sidebar footer via
> `<SidebarModeToggle>`. Dock simply imports `<ToggleTheme>` from
> `@modules-fm/ui/components/toggle-theme` and renders it inside
> the dock cluster (see A4 layout above).

Notes:

- **Don't reuse the name `DashboardThemeToggle`.** That symbol is
  already exported from
  `(shell)/settings/_components/dashboard-theme-toggle.tsx` and
  controls a different thing (per-tenant chrome opt-in Switch). If
  the dock needs custom layout chrome around `<ToggleTheme>` (e.g.
  glass-border to match the spotlight aesthetic), wrap it in a
  `DockModeToggle` rather than overloading the existing name.
- The provider is global — `next-themes` `attribute="class"` already
  flips `<html>.dark` for the entire app. No new provider mount in
  `(dashboard)`.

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

The `@skiper-ui` registry entry lives in `apps/web/components.json`
on the parent `feat/marketing-landing` branch already (it's how
Skiper26 installed). After the rebase Slice B inherits it for free.

Files we expect:

- `_components/modules-expand-horizontal.tsx` — wraps Skiper52's
  `HoverExpand_001`.
- `_components/modules-expand-vertical.tsx` — wraps Skiper53
  (vertical companion).
- `_components/modules-carousel.tsx` — wraps Skiper48's
  `Carousel_002`.

#### B5. Module → card data adapter

Skiper52/53/48 all want `images: { src; alt; code }[]` (or
`src; alt` for the carousel). The module registry doesn't include
preview imagery today. Three implementation options:

a. **Optional `previewImage` field on each manifest** (preferred).
   Add `previewImage?: string` to the module manifest type in
   `packages/modules/`, document that it should be a
   `/modules/<slug>.png` under `apps/web/public/`. Modules without
   one fall back to a generated placeholder card (CSS gradient +
   module initial).
b. Generate previews via the theme — e.g. a per-module SVG built
   from the manifest name + category color. Cheap, no asset
   pipeline.
c. Hold the redesign on Slice A only and ship Slice B in a follow-up
   once we have curated preview imagery.

Recommended: (a) with a typed CSS-gradient fallback so we can ship
without waiting on assets and progressively add real images. **Open
question #3 — still awaits user confirmation; doesn't block
update_02.**

#### B6. Card actions

Skiper52/53 are gallery-style hover components — they don't surface
buttons natively. For the enable/disable/manage actions we'll
overlay a small action group on each card:

- Enabled: "Manage →" link + "Disable" button.
- Disabled (catalog active): "Enable" button.
- Disabled (catalog deprecated/hidden/missing): "Unavailable" pill.

These overlay top-right of the card with backdrop-blur so they read
on any image. The `disableModule` / `enableModule` server actions
([modules/_actions.ts](apps/web/app/(platform)/dashboard/(shell)/modules/_actions.ts))
stay unchanged.

For the carousel, actions render in a fixed footer below the swiper
viewport so they don't get caught by the swipe gesture.

## Decisions made (locked)

- **Storage: per-tenant `tenantSettings.preferences.navMode`.** Lives
  in the existing extensible JSONB. Migration-free. Surfaced in
  `/dashboard/settings` alongside the chrome theme opt-in. (Open
  question #1 → resolved.)
- **Theme infra: reuse, don't introduce.** The dashboard already
  has `next-themes` + `<ToggleTheme>` shipped via
  `dashboard-theme-updates`. Dock simply slots the existing primitive
  in. (Open question #2 → moot.)
- **Dock overflow: avatar popover anchored to the dock cluster.**
  Houses email, View Site, admin link, sign-out. (Open question #4
  → resolved.)
- **Mobile dock: icons only.** Each nav item already has a lucide
  icon; below `sm` labels hide, no Sheet fallback. (Open question
  #6 → resolved.)
- **Manual install for shadcn-registered components.** Expect every
  `npx shadcn add` to land in `packages/ui` and move it manually,
  per `feat/marketing-landing` `update_02.md` finding.
- **Slices ship as separate PRs.** Slice A (`update_02`) and Slice B
  (`update_03`) each get their own stacked PR off this planning
  branch. Lets review focus on one chrome change at a time.

## Open questions (Slice B only)

3. **Module preview imagery.** Manifests have no images today.
   Recommended path adds `previewImage?: string` to the module
   manifest with a generated-gradient fallback. **Confirm before
   `update_03`.**
5. **Module card asset for the hero modules.** `hero` is the only
   shipped real module. We'll need at least one representative
   preview asset to validate the redesign visually before merging
   Slice B.

## State

`plan` — Slice A scope is locked; ready to open `update_02.md` and
the `dashboard-ui-finesse/nav-modes` branch. Slice B awaits the two
remaining open questions above.

## Slice plan

| update | branch (off this) | scope |
|---|---|---|
| `update_02` | `dashboard-ui-finesse/nav-modes` | A1–A5: extend `TenantPreferences` + `/settings` UI + chrome dispatcher in `(shell)/layout.tsx` + Spotlight dock + dock utility popover + slot existing `<ToggleTheme>` in dock. Stacked PR off this planning branch. |
| `update_03` | `dashboard-ui-finesse/modules-redesign` | B1–B6: breakpoint dispatch + Skiper52/53/48 + manifest preview field + card actions overlay. Stacked PR off `update_02`. |

## For the next session

This update is the **plan**, not execution. Implementation lives in
`update_02.md` (Slice A) and later `update_03.md` (Slice B).

When implementing, the marketing-landing workstream's
`update_02.md` is the canonical reference for the
"shadcn-add-writes-to-the-wrong-package" workaround. Don't
re-discover it. Read once, follow the manual move + revert routine.

Don't fork `<ToggleTheme>` and don't introduce a new theme provider
— both already exist in `packages/ui` and at the app root
respectively.
