# update_02 — Slice A: dashboard light/dark mode toggle

## Goal

Wire `next-themes` (already in `packages/ui` deps, currently
unmounted) and add a shadcn-standard mode toggle to the dashboard
sidebar footer. Standalone, doesn't touch tenant theming or the
theme editor.

## Entry state

- Branch `claude/hardcore-feynman-4cadfd` (worktree), tracking
  `origin/main` at `038964e`. Worktree clean.
- Workstream kickoff at `update_01.md`.
- `next-themes@^0.4.6` already in `packages/ui/package.json`. Not
  imported anywhere yet.
- `globals.css` declares `:root { … }` light + `.dark { … }` dark
  with the `@custom-variant dark (&:is(.dark *))` rule that engages
  `dark:` Tailwind utilities (`packages/ui/src/styles/globals.css`).
- Sidebar footer has a `<UserEmailRow>` pattern that hides on
  `state === 'collapsed' && !isMobile`
  (`apps/web/app/(platform)/dashboard/_components/app-sidebar.tsx:229`).

## What this lands

### New file: `packages/ui/src/components/theme-provider.tsx`
Thin `'use client'` wrapper around `next-themes`'s `ThemeProvider`
so apps import from `@modules-fm/ui` rather than reaching into the
hoisted `next-themes`. Same pattern shadcn's docs recommend.

### New file: `apps/web/app/(platform)/dashboard/_components/mode-toggle.tsx`
Standard shadcn `<ModeToggle>`. `'use client'`. Uses
`<DropdownMenu>` from `@modules-fm/ui/components/dropdown-menu`,
`Sun`/`Moon`/`Monitor` icons from `lucide-react`, and `useTheme`
from `next-themes`. Trigger button shows the icon matching the
currently selected theme (not the resolved theme — so "System"
shows `Monitor`). Three menu items: Light, Dark, System.

### Edit: `apps/web/app/layout.tsx`
Add `suppressHydrationWarning` to `<html>` so React doesn't warn
about the class-attribute drift `next-themes` introduces on first
paint.

### Edit: `apps/web/app/providers.tsx`
Wrap `<QueryClientProvider>` in `<ThemeProvider attribute="class"
defaultTheme="system" enableSystem disableTransitionOnChange>`. The
`disableTransitionOnChange` flag is the shadcn-recommended default
to avoid flicker when CSS-transitioned elements switch palette.

### Edit: `apps/web/app/(platform)/dashboard/_components/app-sidebar.tsx`
Mount `<ModeToggleRow>` inside `<SidebarFooter>` above the
`<UserEmailRow>` line. Same hide-when-collapsed pattern.

## Critical files (paths)

- `packages/ui/src/components/theme-provider.tsx` (new)
- `apps/web/app/(platform)/dashboard/_components/mode-toggle.tsx` (new)
- `apps/web/app/layout.tsx`
- `apps/web/app/providers.tsx`
- `apps/web/app/(platform)/dashboard/_components/app-sidebar.tsx`

## Decisions

- **`<ThemeProvider>` lives on the root, not the dashboard layout.**
  Tenant pages on `/s/[host]/…` don't read `<html>.dark` (their
  theme is always emitted under their own scope or `:root` directly),
  so mounting `<ThemeProvider>` at the root is safe and keeps the
  marketing site / auth pages dark-mode-capable for free.
  That said, `next-themes` only adds the class to `<html>` on the
  client; the tenant render path doesn't depend on it.
- **`disableTransitionOnChange` enabled** — matches shadcn's
  reference implementation; avoids transition flashes on the
  many bg/fg colour transitions across the dashboard chrome.
- **No telemetry / no logging.** The toggle stores in localStorage
  via `next-themes` itself; we don't log mode changes.
- **No keyboard shortcut yet.** Polish tier; can add `?` cheat-sheet
  later if the user wants one.

## Verification plan

1. `pnpm install --frozen-lockfile`
2. `pnpm typecheck` (expect 11/11 green)
3. `pnpm dev`; log in to `localhost:3000/dashboard`.
4. Confirm sidebar footer has a sun/moon icon button just above the
   email row. Click → menu opens with Light / Dark / System.
5. Choose Dark → `<html>` gains class `dark`; sidebar bg, header,
   content all flip to dark palette. Trigger icon swaps to Moon.
6. Choose System → trigger icon swaps to Monitor; class on `<html>`
   matches OS preference.
7. Reload page — chosen mode persists (next-themes stores in
   localStorage at `theme`).
8. Collapse sidebar (rail click) — toggle hides; expand — re-appears.
9. Visit `/dashboard/theme` and `/dashboard/pages/<id>` — scoped
   `[data-theme-preview]` previews still respect their own mode
   toggle, NOT the dashboard's. (Verified by inspection of the
   `dark-as-root` rule's specificity.)
10. `curl http://demo.localhost:3000/` — public tenant render
    unchanged.

## What changed (as shipped)

- **`packages/ui/src/components/theme-provider.tsx`** (new) — thin
  client wrapper around `next-themes`'s `ThemeProvider`. Re-exports
  `useTheme` so `apps/web` consumers don't need a direct
  `next-themes` import (kept the dep an implementation detail of
  `@modules-fm/ui`).
- **`packages/ui/src/components/toggle-theme.tsx`** (new) — adapted
  from https://21st.dev/r/sshahaider/toggle-theme. Three-icon radio
  pill (Monitor / Sun / Moon) with a `framer-motion` `layoutId`
  indicator that slides between options. SSR-safe (renders an
  `h-8 w-24` placeholder until mount). Adapted: `'@/lib/utils'` →
  `'@modules-fm/ui/lib/utils'`; added `key`/`type=button` on the
  buttons; fixed the `THEME_[OPTIONS.map]` typo from the source.
- **`apps/web/app/(platform)/dashboard/_components/mode-toggle.tsx`**
  (new) — thin sidebar wrapper. Renders the shared `<ToggleTheme>`
  primitive inside a centered flex container. Hides when sidebar
  is collapsed (`state === 'collapsed' && !isMobile → null`),
  matching `<UserEmailRow>`. The `useTheme` hook lives inside
  `<ToggleTheme>` so this wrapper has no client state of its own
  beyond the sidebar gate.
- **`packages/ui/package.json`** — added `framer-motion@^12.38.0`
  dep (drives the `layoutId` slide animation in the new pill).
- **`apps/web/app/layout.tsx`** — `<html>` gains
  `suppressHydrationWarning`. Required because `next-themes`
  rewrites the class client-side.
- **`apps/web/app/providers.tsx`** — wraps `<QueryClientProvider>`
  in `<ThemeProvider attribute="class" defaultTheme="system"
  enableSystem disableTransitionOnChange>`. Imports the wrapper
  from `@modules-fm/ui`.
- **`apps/web/app/(platform)/dashboard/_components/app-sidebar.tsx`**
  — adds a new `<SidebarMenuItem>` row at the top of
  `<SidebarFooter>` containing `<ModeToggle>`.

## Pre-pull (incident)

`origin/main` advanced past the worktree's HEAD mid-session
(PRs #71, #72 merged). My worktree was at `038964e` from the
earlier fetch but the actual `origin/main` was at `7c6702b`. Caught
when an unrelated typecheck error in `dialog-drawer.tsx` surfaced
that had been fixed in PR #71. Stashed the working tree,
fast-forwarded `claude/hardcore-feynman-4cadfd` to `7c6702b`, popped
the stash. No conflicts. Lesson for future sessions: re-`fetch`
right before a typecheck if the session has been long.

## Runtime verification (in `pnpm dev`, viewport 1280×800)

1. `/dashboard` renders. Sidebar footer shows new "Theme" row above
   user email. Trigger icon = Monitor (default = system, OS = dark).
2. Click trigger → dropdown opens with Light / Dark / System items.
3. Click **Light** → `<html>.className === 'light'`,
   localStorage `theme === 'light'`, trigger icon = Sun.
   Sidebar + content flip to light palette.
4. Click trigger → click **Dark** → `<html>.className === 'dark'`,
   trigger icon = Moon.
5. Click **System** → `theme === 'system'`, icon = Monitor,
   resolved class follows OS preference.
6. Toggle the SidebarRail → sidebar collapses, ModeToggle hides
   (matching `<UserEmailRow>`). Sign-out remains as icon-only.
   Re-expand → toggle re-appears.
7. Set dashboard to Light, navigate to `/dashboard/theme` →
   `<html>.className === 'light'` AND
   `[data-theme-preview].classList.contains('dark') === true`
   (saved tenant theme defaultMode is dark). Confirms the scoped
   preview is independent of the dashboard mode. Screenshot
   captured: dashboard chrome in light, inline preview in dark.
8. `curl -I http://demo.localhost:3000/` → 200, response HTML's
   `<html lang="en">` carries no `.dark` class — public tenant
   render unaffected.
9. `pnpm typecheck` → 13/13 successful.
10. `pnpm modules:check-mount-paths`, `pnpm modules:check-vercel-json`
    → green.

## Decisions made (as executed)

- **Re-export `useTheme` from `@modules-fm/ui/components/theme-provider`**
  rather than adding `next-themes` to `apps/web/package.json`.
  Keeps `next-themes` an implementation detail of the UI package.
  One import surface for consumers.
- **`disableTransitionOnChange` on `<ThemeProvider>`** — matches
  shadcn's reference implementation; the dashboard has many
  `transition-colors`-flavoured surfaces that would flicker on
  swap otherwise.
- **`useEffect` + `useState` mount gate inside `<ModeToggle>`** —
  `useTheme()` returns `undefined` for `theme` on the server, so
  the trigger icon would otherwise hydration-mismatch. We render
  Monitor as a deterministic placeholder until mount.
- **`side="top"` `align="start"` on `<DropdownMenuContent>`** so
  the menu opens **upward** — the toggle sits at the bottom of
  the sidebar; defaulting to `bottom` would clip below the
  viewport.
- **No collapsed-state icon-only variant.** User explicitly chose
  hide-on-collapse to match `<UserEmailRow>`. Sign-out stays
  visible as an icon-only button — that's its existing behaviour;
  keeping the toggle hidden avoids two competing icon-only rows
  inside a 48px column.
- **Toggle visual changed to the 21st.dev radio-pill** (mid-slice,
  per user redirect). The earlier `<DropdownMenu>` shipped first
  and worked; the user redirected to the pill component for the
  inline three-state affordance. Ported the source verbatim into
  `packages/ui` (our shadcn primitives location), with three
  small adaptations noted under "What changed". `framer-motion`
  was already in the lockfile as a transitive dep at `^12.38.0`,
  promoted to a direct dep of `@modules-fm/ui` so future
  consumers can import it without relying on the hoist.

## State

complete — committed locally on `claude/hardcore-feynman-4cadfd`.

## For the next session

Slice A landed. Slice B (`tenant_settings` table + chrome opt-in)
is the next concrete unit; see `update_01.md` for the locked-in
decisions, particularly:

- New `tenant_settings` table (Drizzle migration), one row per
  tenant, key columns `(tenant_id PK FK, dashboard_chrome_theme
  boolean default false, ...)`.
- New `tenantSettings.get` (auto-creates default row) +
  `tenantSettings.update` oRPC procedures.
- `(shell)/layout.tsx` server-emits `<style>` (two
  `serializeThemeToCss` calls — `:root { light }` + `.dark { dark }`)
  + fonts `<link>` when `dashboardChromeTheme === true`.
- Settings page Switch + warning row when no theme has been saved
  yet; `router.refresh()` after save.

Pre-flight: re-`git fetch origin main` (origin moved during this
session — happened twice). `pnpm install --frozen-lockfile`,
`pnpm typecheck` (expect 13/13), `pnpm db:seed`. Symlink
`.env.local` from repo root if running on a fresh worktree.
