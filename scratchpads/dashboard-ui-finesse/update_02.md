# update_02 — Slice A: nav-mode preference + Spotlight dock chrome

Implementation plan for the first slice of `dashboard-ui-finesse`.
Surface map and decisions live in `update_01.md` (post-rebase
amendment). This doc is the implementation-time runbook.

## Goal

Ship a per-tenant `navMode` preference (`sidebar` | `dock`) that:

- Persists in `tenantSettings.preferences.navMode`.
- Is changeable from `/dashboard/settings` via a labeled radio
  control adjacent to the existing "Theme on dashboard" Switch.
- Drives `(shell)/layout.tsx` to dispatch to either
  `<DashboardSidebarChrome>` (today's sidebar tree, extracted) or
  `<DashboardDockChrome>` (new — vengenceui Spotlight Navbar with
  the existing `<ToggleTheme>` and an avatar overflow popover).
- Mobile dock collapses to icons-only (no Sheet fallback).

Out of scope:

- Modules page redesign (Slice B / `update_03`).
- Any change to `<ToggleTheme>` or the theme provider — both
  already exist; only consume.
- A tenant-level chrome theme audit. The dock will inherit whatever
  `dark:` coverage the dashboard surfaces have today.

## Branch / PR shape

- Branch: `dashboard-ui-finesse/nav-modes`, cut from
  `dashboard-ui-finesse` (current planning branch tip).
- Stacked PR off `dashboard-ui-finesse` (PR #83). Title:
  `dashboard-ui-finesse/nav-modes: Slice A — sidebar/dock preference + Spotlight chrome`.
- Don't pile commits onto PR #83 — that's the planning PR.

## Prereqs (already met after the rebase)

- `tenantSettingsRouter` in `packages/orpc/src/routers/tenant-settings.ts`
  with `get` / `update` and partial-merge.
- `TenantPreferences` type in `packages/db/src/schema/core.ts`
  (currently `{ dashboardChromeTheme?: boolean }`).
- `<ThemeProvider>` mounted at `apps/web/app/providers.tsx` with
  `attribute="class"`.
- `<ToggleTheme>` in `packages/ui/src/components/toggle-theme.tsx`.
- shadcn `<RadioGroup>` already in `packages/ui/components/ui/`
  (verify before step 2; if missing, `npx shadcn add radio-group`
  using the manual-install routine — see step 4).

## Implementation steps (in order)

### 1. Extend `TenantPreferences` + Zod patch schema

Files:

- `packages/db/src/schema/core.ts` — add `NavMode` type, extend
  `TenantPreferences` with `navMode?: NavMode`.
- `packages/orpc/src/routers/tenant-settings.ts` — extend
  `tenantPreferencesPatchSchema` with
  `navMode: z.enum(['sidebar', 'dock']).optional()`.

Run `pnpm typecheck` from repo root after; no DB migration needed.

### 2. Local nav-mode constants module

New file: `apps/web/app/(platform)/dashboard/_lib/nav-mode.ts`

```ts
import type { NavMode } from '@modules-fm/db/schema/core';

export const NAV_MODES = ['sidebar', 'dock'] as const satisfies readonly NavMode[];
export const DEFAULT_NAV_MODE: NavMode = 'sidebar';

export function parseNavMode(raw: string | null | undefined): NavMode {
  return (NAV_MODES as readonly string[]).includes(raw ?? '')
    ? (raw as NavMode)
    : DEFAULT_NAV_MODE;
}

export type { NavMode };
```

Adding a future mode is then a one-line append to `NAV_MODES` plus a
new branch in the chrome dispatcher.

### 3. Settings page — `NavModeSetting` + server action

Files:

- New: `apps/web/app/(platform)/dashboard/(shell)/settings/_components/nav-mode-setting.tsx`
  — client `<RadioGroup>` mirroring the optimistic pattern in
  `dashboard-theme-toggle.tsx` (`useState` + `useTransition` +
  `router.refresh()`).
- New: `apps/web/app/(platform)/dashboard/(shell)/settings/_actions.ts`
  may need a new export `setNavModeAction` (or extend
  `commitTenantPreferences` if it already accepts a partial preferences
  patch — check first; if so, the client just calls
  `commitTenantPreferences({ preferences: { navMode } })`).
- Edit: `apps/web/app/(platform)/dashboard/(shell)/settings/page.tsx`
  — read `tenantPrefs.navMode ?? 'sidebar'` from the existing
  `tenantSettings.get()` payload (no extra fetch); render a new
  `<section>` with `<NavModeSetting>` adjacent to the "Theme on
  dashboard" section.

### 4. (If needed) shadcn `<RadioGroup>` install

Verify: `ls packages/ui/components/ui/radio-group.tsx` (or grep
`packages/ui/src/components` for `RadioGroup`).

If absent: `npx shadcn add radio-group` from repo root, **expect**
it to land in `packages/ui/components/ui/radio-group.tsx`. Move
manually if the rest of the package lives elsewhere; revert any
spurious `packages/ui/package.json` / `pnpm-lock.yaml` deltas. (See
`scratchpads/marketing-landing/update_02.md` for the canonical
routine.)

### 5. Extract `NAV_ITEMS` to a shared module

New file: `apps/web/app/(platform)/dashboard/_components/nav-items.ts`

Move the literal `ITEMS` array out of `app-sidebar.tsx` so both the
sidebar and dock can render from one source. Also export
`ADMIN_ITEM` and the `NavItem` type.

Edit `app-sidebar.tsx` to import `NAV_ITEMS` and `ADMIN_ITEM` from
the new module — no behavioural change.

### 6. Extract `DashboardSidebarChrome`

New file: `apps/web/app/(platform)/dashboard/(shell)/_components/dashboard-sidebar-chrome.tsx`

Move the `<SidebarProvider><AppSidebar/><SidebarInset><ShellHeader/>{children}</SidebarInset></SidebarProvider>`
tree out of `(shell)/layout.tsx` into this client/server-mixed
component. It takes a `DashboardChromeProps` shape:

```ts
export type DashboardChromeProps = {
  tenant: { slug: string; name: string; primaryDomain: string | null } | null;
  userEmail: string | null;
  isPlatformAdmin: boolean;
  moduleCount: number;
  defaultSidebarOpen: boolean;
  children: ReactNode;
};
```

`(shell)/layout.tsx` now only does data fetching and dispatch.

### 7. Build `DashboardDockChrome` + Spotlight Navbar install

Steps:

a. `npx shadcn add "https://www.vengenceui.com/r/spotlight-navbar.json"`
   from repo root. **Expect** it to land in
   `packages/ui/components/ui/spotlight-navbar.tsx`.

b. Move it to
   `apps/web/app/(platform)/dashboard/_components/spotlight-navbar.tsx`.
   Revert the `packages/ui/package.json` and `pnpm-lock.yaml` deltas
   the CLI introduces. `framer-motion` is already in `apps/web`
   deps; nothing else to install.

c. Inline any registry utility classes (`glass-border`,
   `spotlight-nav-bg`, `spotlight-nav-shadow`, etc.) into either:
   - a new `apps/web/app/(platform)/dashboard/_components/dock.css`
     imported only by the dock chrome, OR
   - a `.dashboard-dock { … }` scoped block in
     `apps/web/app/globals.css`.

   Pick whichever matches existing patterns; check whether the
   marketing-landing skiper-toggle inlined utilities into
   `globals.css` and follow suit.

d. New: `apps/web/app/(platform)/dashboard/(shell)/_components/dashboard-dock-chrome.tsx`
   — same `DashboardChromeProps` shape. Layout:

   ```tsx
   <div className="dashboard-dock relative flex h-svh flex-col overflow-hidden">
     <ShellHeader />
     <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
       {children}
     </main>
     <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center">
       <div className="pointer-events-auto flex items-center gap-2">
         <SpotlightNavbar items={navItems} defaultActiveIndex={…} onItemClick={…} />
         <DockUtilityPopover
           tenant={tenant}
           userEmail={userEmail}
           isPlatformAdmin={isPlatformAdmin}
         />
         <ToggleTheme />
       </div>
     </div>
   </div>
   ```

   `navItems` is built from `NAV_ITEMS` (+ `ADMIN_ITEM` when
   `isPlatformAdmin`), mapped to whatever shape Spotlight expects.
   `defaultActiveIndex` derives from the current pathname using a
   shared `isActive` helper extracted from `app-sidebar.tsx`.

   `onItemClick` calls `router.push(item.href)`.

### 8. Build `DockUtilityPopover`

New file: `apps/web/app/(platform)/dashboard/_components/dock-utility-popover.tsx`

Trigger: a small button (avatar circle with the user's email initial,
or a generic `MoreHorizontal` lucide icon) styled to match the dock.
Content: shadcn `<Popover>` with:

- User email row (mono text, truncate).
- `tenant` ? `<a href={viewSiteUrl(tenant)}>View site</a>` : null.
- `isPlatformAdmin` ? `<Link href="/admin">Admin</Link>` : null.
- `<form action={signOutAction}><button type="submit">Sign out</button></form>`.

Reuse `viewSiteUrl` from `app-sidebar.tsx` (extract to a small helper
module if needed: `_components/view-site-url.ts`). Reuse
`signOutAction` directly.

### 9. Mobile fallback — icons-only dock

Inside `dashboard-dock-chrome.tsx`, gate label rendering with a CSS
breakpoint (`hidden sm:inline` on the `<span>` inside each Spotlight
cell), or pass a prop into Spotlight if it exposes one. The lucide
icons stay at every breakpoint.

`DockUtilityPopover` and `<ToggleTheme>` keep the same affordance —
they're already icon-pitch.

### 10. Dispatcher in `(shell)/layout.tsx`

Final shape (skeleton):

```tsx
export default async function DashboardShellLayout({ children }: { children: ReactNode }) {
  const [user, cookieStore, incoming] = await Promise.all([getUser(), nextCookies(), nextHeaders()]);
  const defaultOpen = cookieStore.get('sidebar_state')?.value !== 'false';
  const caller = await createServerCaller(incoming);
  const [myTenants, whoami] = await Promise.all([
    caller.tenants.listMine(),
    caller.auth.whoami(),
  ]);
  const first = myTenants[0]?.tenant ?? null;

  let moduleCount = 0;
  let navMode: NavMode = DEFAULT_NAV_MODE;
  if (first) {
    const scoped = new Headers(incoming);
    scoped.set('x-tenant-id', first.id);
    const scopedCaller = await createServerCaller(scoped);
    const [modules, settings] = await Promise.all([
      scopedCaller.tenantModules.list(),
      scopedCaller.tenantSettings.get(),
    ]);
    moduleCount = modules.length;
    navMode = parseNavMode(settings.preferences?.navMode);
  }

  const chromeProps: DashboardChromeProps = {
    tenant: first ? { slug: first.slug, name: first.name, primaryDomain: first.primaryDomain } : null,
    userEmail: user?.email ?? null,
    isPlatformAdmin: whoami?.isPlatformAdmin ?? false,
    moduleCount,
    defaultSidebarOpen: defaultOpen,
    children,
  };

  return navMode === 'dock'
    ? <DashboardDockChrome {...chromeProps} />
    : <DashboardSidebarChrome {...chromeProps} />;
}
```

## Verification

Local:

- `pnpm typecheck` from repo root.
- `pnpm lint` from repo root.
- `pnpm dev` from `apps/web`, sign in, hit `/dashboard/settings`,
  flip nav mode → expect chrome to swap on the next render
  (`router.refresh()` from the action).
- Toggle theme inside the dock — expect `<html>.dark` to flip and
  the dock surface to update.
- Resize to `< sm` — expect labels to drop, icons remain.
- Open `DockUtilityPopover`, click View Site / sign out — expect
  same behaviour as today's sidebar.

If sandbox can't run Supabase:

- Log "did not run dev / supabase smoke" to
  `scratchpads/dashboard-ui-finesse/verification-outstanding.md` so
  the next session knows to retry.

## Test plan (PR description)

- [ ] `tenantSettings.update({ preferences: { navMode: 'dock' } })`
      persists and round-trips via `tenantSettings.get()`.
- [ ] `/dashboard/settings` shows the radio with current value
      pre-selected; flipping it writes through.
- [ ] Dashboard chrome flips on next navigation after the toggle
      (no manual reload).
- [ ] Sidebar mode still renders identically to pre-PR (no
      regression in `<ToggleTheme>` placement, `<UserEmailRow>`,
      sign-out, View Site link).
- [ ] Dock variant: Spotlight cells render; active cell tracks
      pathname; clicking navigates; popover surfaces email + View
      Site + admin (if applicable) + sign out.
- [ ] `<ToggleTheme>` inside the dock toggles `<html>.dark` and
      survives navigation (it's the same primitive as in the
      sidebar — should "just work").
- [ ] Mobile (< sm): dock cells become icons-only; popover and
      toggle still operable.
- [ ] No TypeScript regressions; lint passes.

## Open follow-ups for `update_03` (Slice B)

Doesn't block this PR but still needs answers before opening
update_03 / the modules redesign branch:

- Q3: confirm `previewImage?: string` on the module manifest with
  generated-gradient fallback.
- Q5: at least one preview asset for the `hero` module so the
  redesign has real content to validate against.

## State

`pending` — branch not yet cut. Force-push of the rebased
`dashboard-ui-finesse` is already done (PR #83 updated).
