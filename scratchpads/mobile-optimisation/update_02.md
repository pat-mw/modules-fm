# update_02 — Dashboard sidebar → shadcn Sidebar primitive

## Goal

Replace the hand-rolled fixed-width dashboard sidebar with the shadcn
`Sidebar` primitive so it's responsive (off-canvas Sheet on mobile),
collapsible to an icon-only rail on desktop, and persists open/closed
state across navigations via cookie. Foundation for the per-page
mobile audit + fixes that follow.

## Entry state

- Branch: `claude/admiring-clarke-cf74eb` (worktree branch off `main`).
- Worktree clean at start; `pnpm install --frozen-lockfile` clean,
  `pnpm typecheck` 11/11 green at entry.
- The shadcn `Sidebar` primitive already lives at
  `packages/ui/src/components/sidebar.tsx` (added during a prior
  shadcn pass, never wired up). Sidebar CSS variables (`--sidebar`,
  `--sidebar-foreground`, `--sidebar-accent`, etc.) already exist
  in `packages/ui/src/styles/globals.css` for both light and dark.

## What changed

- **`apps/web/app/(platform)/dashboard/_components/sign-out-action.ts`**
  — new file. Extracts the previously-inline server action into its
  own `'use server'` module so the client `<AppSidebar>` can import
  it as a `<form action={signOutAction}>` target. Same behaviour as
  the prior inline action: sign out and redirect to `/`.
- **`apps/web/app/(platform)/dashboard/_components/app-sidebar.tsx`**
  — new file (replaces both `sidebar.tsx` and `sidebar-nav.tsx`).
  Client component built on shadcn primitives:
  `<Sidebar collapsible="icon">` with `<SidebarHeader>` (brand row +
  View site row), `<SidebarContent>` containing the main nav
  (`SidebarMenu` of Overview / Pages / Modules / Domains / Theme /
  Settings) plus a separated Admin section when
  `isPlatformAdmin`, and `<SidebarFooter>` (user email + sign-out
  form). Each `SidebarMenuButton` carries a `tooltip` so the
  collapsed icon-rail surfaces the label on hover. The Modules badge
  reuses `<SidebarMenuBadge>` for parity with the prior count pill.
  `<SidebarRail>` enables drag-to-toggle on desktop. Active-link
  match is the same predicate as before (exact for `/dashboard`,
  prefix for everything else).
- **`apps/web/app/(platform)/dashboard/_components/shell-header.tsx`**
  — new file. Sticky 48px-high top bar that hosts `<SidebarTrigger>`
  on every page (per the kickoff: "collapsible on every page on
  desktop", and on mobile the same trigger opens the drawer). Just
  the trigger + a vertical separator — page-specific titles still
  live in each page's body.
- **`apps/web/app/(platform)/dashboard/(shell)/layout.tsx`** —
  rewrite. Now reads the `sidebar_state` cookie on the server to
  seed `<SidebarProvider defaultOpen>`, eliminating the
  default-open → collapsed flash for users who collapsed the
  sidebar previously. Wraps the tree as
  `<SidebarProvider className="h-svh"><AppSidebar /><SidebarInset className="h-svh overflow-hidden"><ShellHeader /><div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div></SidebarInset></SidebarProvider>`.
  The shell forces a viewport-bound height on both the provider
  wrapper and the inset, then wraps `{children}` in a flex column
  with `overflow-y-auto`. This restores the prior shell's scroll
  contract: the document never scrolls; the children container
  does. **Without this**, child pages that rely on `h-full` to
  bound their internal scroll regions (theme editor's left
  controls panel + right preview, future page-builder shells)
  collapse to height 0 because the shadcn primitive's default
  `min-h-svh` doesn't propagate a real bound. Caught during PR
  review when `/dashboard/theme`'s inner scroll regions stopped
  working.
- **Deleted** `apps/web/app/(platform)/dashboard/_components/sidebar.tsx`
  and `apps/web/app/(platform)/dashboard/_components/sidebar-nav.tsx`
  (both fully superseded by `app-sidebar.tsx`). No external imports
  pointed at them — confirmed via grep.

## Decisions made

- **`collapsible="icon"`, not `"offcanvas"`, on desktop.** The brief
  asked for "collapsible on every page on desktop"; icon-rail keeps
  the nav reachable in one click while reclaiming ~13rem of horizontal
  space. Off-canvas would hide the nav entirely behind a button
  press, which is a regression vs. the always-on prior sidebar.
  Mobile auto-uses Sheet via the primitive's `useIsMobile`.
- **Cookie-seeded `defaultOpen`, not client-only state.** The shadcn
  primitive sets the cookie on toggle (`max-age` 7 days). Reading it
  in the RSC layout means the SSR render matches the user's last
  choice — no flash from default-open to collapsed on reload. We
  read `nextCookies()` alongside `nextHeaders()` in the same
  `Promise.all`.
- **Server action extracted to its own file.** The previous inline
  `<form action={async () => { 'use server'; await signOut('/') }}>`
  pattern only works inside a server component. `AppSidebar` has to
  be a client component (uses `usePathname` for active-link match
  and the new `useSidebar` hook for collapsed-state-aware rendering),
  so the action moves to `sign-out-action.ts`. Same redirect target,
  same signature.
- **Removed the `Promise<never>` return type on `signOutAction`.**
  TypeScript flagged "function returning 'never' cannot have a
  reachable end point" because the `await signOut('/')` call's
  internal `redirect()` throws don't propagate at the type level.
  Inferred `Promise<void>` is correct — the function does return
  (via thrown `redirect`), the type just can't see that. This
  matches every other server action in the codebase.
- **Brand block in `<SidebarHeader>` uses an `m` lockup tile.**
  When the sidebar collapses to icon-rail, the header still needs
  to show *something* — a square logo tile with "m" inside is the
  smallest meaningful brand mark. It's a `<SidebarMenuButton size="lg">`
  with the tile + brand-name+tenant-name stack as its children;
  collapsed, only the tile remains and the labels collapse to nothing
  (the primitive's default behavior for hidden text).
- **Module-count badge stays as `<SidebarMenuBadge>{count}</>`** with
  no count-key indirection. The hand-rolled nav had a `countKey: 'modules'`
  field for future-proofing; with only one badge in flight that's
  unused noise, so it's gone. Re-add when a second nav badge ships.
- **`/admin` is unchanged.** The `(platform)/admin/*` routes use a
  horizontal top bar (`AdminNav`), not a sidebar. The brief named
  "the admin dashboard" and pointed at the artist `/dashboard/*`
  surfaces (the user is admin of their tenant) — `/admin/*` already
  uses a responsive layout via `flex` + `gap-1`. We'll audit it for
  mobile in slice 03 but didn't rebuild it here.
- **`SidebarRail` included.** Adds a thin drag-toggle hit-area on the
  right edge of the sidebar at desktop sizes — costs nothing and
  matches shadcn's reference example. Hidden on mobile by the
  primitive (`sm:flex`).

## Runtime verification

Local stack: `supabase status` shows running, `.env.local` symlinked
into the worktree (per the bootstrap note), `pnpm install
--frozen-lockfile` clean, `pnpm typecheck` 11/11 green after the
`Promise<never>` → inferred-`Promise<void>` fix. `pnpm dev` (via
`preview_start web`) up.

Already-authenticated session reused (Supabase cookie persisted from
previous local sessions). Test matrix:

| Viewport | Action | Result |
|----------|--------|--------|
| Desktop 1440×900, default open | Visit `/dashboard` | Full sidebar with brand, View site, nav items, Admin (separated), user email + Sign out. Active-state highlight on Overview correct. Modules nav badge shows `2`. |
| Desktop, click `<SidebarTrigger>` | Sidebar collapses to icon-rail | Icons only, brand tile preserved, separator + Admin icon below. `data-state="collapsed"`. Cookie `sidebar_state=false` set (verified via `document.cookie`). |
| Desktop, set cookie back to `true` and reload | `data-state="expanded"` | Full sidebar restored on first paint — no flash. |
| Mobile 375×812 | Default load | Sidebar hidden, only the trigger button visible at the top. Page content fills full width. |
| Mobile, click trigger | Off-canvas drawer slides in | All nav items visible inside Sheet, dimmed scrim behind, active-state highlight on current page (Overview). Tap any nav link → navigates and drawer auto-closes. |
| Mobile, navigate to `/dashboard/modules` via drawer link | Server logs `GET /dashboard/modules 200`, hero/links rows render | Drawer closed automatically; sidebar trigger still in top bar. |
| Desktop, visit `/dashboard/theme` | Theme editor renders normally | Color categories accordion, live-site preview iframe in right column, no scroll bleed. |
| Desktop, visit `/dashboard/pages/[pageId]` (page builder) | No shell sidebar, no shell header | Builder's own top bar + three-pane body present. The `(shell)` chrome is bypassed because the builder lives outside the route group, exactly as before. |

Errors:

- **No new console errors.** The pre-existing radix `aria-controls`
  hydration mismatch on the Pages list's `CreatePageDialog` is
  unchanged — flagged in
  `scratchpads/mvp-surfaces/verification-outstanding.md` and tracked
  for a separate cleanup pass.
- **No server errors** in the dev server logs across the full
  navigation sequence above.

Not exercised this session (acceptable for this PR; for slice 03+):

- Cmd/Ctrl+B keyboard shortcut — built into the primitive, not
  re-tested here.
- Real sign-out via the form — would log out the dev session;
  the form `action={signOutAction}` wiring is structurally identical
  to the previous inline server action, so confidence is high.
- Tablet (768–1023px) — neither preset; the `useIsMobile` hook splits
  at 768px, so 768+ behaves identically to desktop.

## Open questions / blockers

- **Pre-existing hydration mismatch** on `CreatePageDialog`'s
  `aria-controls` ID. Not introduced by this slice, not blocking.
  Worth a small follow-on once the audit pass surfaces other radix
  primitives with the same pattern.

## Follow-up commits (post-PR-open): scroll-containment + theme grid

Two follow-ups landed on this branch in response to the first
review pass.

**1. Shell-level: bound the inset to viewport.**
`<SidebarProvider>` ships `min-h-svh` (not `h-svh`), so child pages
relying on `h-full` for internal-scroll layouts (theme editor)
collapsed to height 0.

- `<SidebarProvider className="h-svh">` and
  `<SidebarInset className="h-svh overflow-hidden">` force a real
  viewport bound on both layers.
- `{children}` is now wrapped in
  `<div className="flex min-h-0 flex-1 flex-col overflow-y-auto">`,
  restoring the prior shell's "container scrolls, document doesn't"
  contract.

**2. Theme editor: bound the grid row.**
Even with the shell fixed, expanding categories on the left or
rendering the long Components preview on the right pushed the grid
row taller (CSS grid's default `auto` rows size to the *taller*
column). The shell wrapper would scroll with both panels moving
together — not the prior behaviour where each side scrolled
independently.

- `theme-editor.tsx`: added `grid-rows-[minmax(0,1fr)]` to the
  outer grid. Forces the single row to exactly match the grid's
  bounded height regardless of column content height.
- Each column now scrolls inside its own bound: the left's
  `overflow-y-auto` controls panel was already there;
  `ComponentsPreviewPanel` and `InlineSitePreviewPanel` each
  carry their own internal `overflow-y-auto` containers, so no
  extra wrapper was needed on the right column.

Verified at desktop 1440×900 (`/dashboard/theme`):

- All 9 colour categories expanded → left controls panel at
  644px viewport / 1774px content, scrolls internally.
- Components preview tab → right panel at 778px viewport /
  843px content, scrolls internally.
- Document stays at `scrollHeight === viewportHeight` (900); no
  outer scroll, panels truly independent.
- `/dashboard/modules`, `/dashboard/pages`, `/dashboard` still
  render naturally inside the bounded inset (auto-flow content
  shorter than the viewport — no scroll triggered, identical to
  before).

## State

complete — sidebar primitive migrated, runtime-verified across
desktop expanded / desktop collapsed / mobile drawer, typecheck
green, no new errors.

## For the next session

This is slice 02 of `mobile-optimisation`. Slice 03 is the
**audit pass**: walk every page on the inventory in
`update_01.md` (auth pages, dashboard content pages, page builder,
theme editor, admin, tenant microsite) at desktop 1440×900 and
mobile 375×812, capture findings using `/design-critique` (or the
equivalent skill) into a single new `update_03.md` in this folder.
**No code changes in slice 03** — the user wants to review the audit
before fixing. After slice 03 lands, slice 04+ are the per-page
fixes, grouped to keep each PR reviewable.

Pre-flight for the next session:
`supabase status` / `pnpm install --frozen-lockfile` /
`pnpm typecheck` (expect 11/11) / `pnpm dev`.
If the worktree has no `.env.local`, symlink from the repo root:
`ln -s /Users/patmw/dev/modules-fm/.env.local .env.local`. Test user
is `pat@modules.fm` / `Hello_123` from the symlinked `.env.local`.
The seeded user is a platform admin, so `/admin/*` is reachable.

Sidebar primitive exports used: `SidebarProvider`, `Sidebar`,
`SidebarInset`, `SidebarTrigger`, `SidebarHeader`, `SidebarContent`,
`SidebarFooter`, `SidebarGroup`, `SidebarGroupContent`, `SidebarMenu`,
`SidebarMenuItem`, `SidebarMenuButton`, `SidebarMenuBadge`,
`SidebarSeparator`, `SidebarRail`, `useSidebar`. All from
`@modules-fm/ui/components/sidebar`. Cookie name: `sidebar_state`,
values `"true"` / `"false"`, max-age 7 days.
