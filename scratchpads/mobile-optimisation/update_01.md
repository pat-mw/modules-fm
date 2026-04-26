# update_01 — `mobile-optimisation` workstream kickoff

## Goal

Make every page in `apps/web` work on mobile breakpoints in addition to
desktop. Today the platform is desktop-only by default — the dashboard
sidebar is fixed-width (`pl-60` always-on), the page builder uses a
three-pane flex row that overflows below ~1024px, and the theme editor
splits the viewport into a controls column + a sticky preview iframe
that doesn't fold on small screens. This workstream walks every page,
audits both breakpoints, and lands fixes — likely several PRs.

## Entry state

- Branch: cut from `main` (currently at `6f0cda8` — empty-slug home +
  inline collision validation).
- `mvp-surfaces/` is the parent workstream that built the dashboard
  shell, page builder, modules UI, admin pages, and the `hero` /
  `links` modules. Its slice plan lives in
  `scratchpads/mvp-surfaces/update_01.md`. Slice G (`shows` module)
  is the only outstanding MVP slice; mobile-optimisation runs
  independently in parallel.
- `theme-editor/` (21 updates) is also done; the editor is feature-
  complete on desktop but its preview-card layout doesn't fold on
  mobile.
- The shadcn `Sidebar` primitive already lives at
  `packages/ui/src/components/sidebar.tsx` (added during a prior
  shadcn `add` pass). It's not yet consumed anywhere — the dashboard
  shell rolls a custom `<aside>` from `dashboard/_components/sidebar.tsx`.
- Mobile breakpoint convention: shadcn's `useIsMobile` hook treats
  `<768px` as mobile (Tailwind `md:`).

## Slice plan

Ordered to land the most disruptive change first so subsequent audits
and fixes happen against the new shell, not the old one.

| # | Slice | What it lands | PR shape |
|---|-------|---------------|----------|
| 02 | **Dashboard sidebar → shadcn primitive** | Replace `apps/web/app/(platform)/dashboard/_components/{sidebar,sidebar-nav}.tsx` with `<SidebarProvider>` + shadcn `<Sidebar>` + `<SidebarTrigger>`. Off-canvas Sheet on mobile, collapsible-to-icon on desktop. Cookie-persisted open/closed state via the primitive's built-in handling. Add a slim mobile/desktop top header that hosts the trigger. Remove the old sidebar files. | One PR off `main`. |
| 03 | **Audit pass — `/design-critique` per page** | Walk every page on mobile (375px) and desktop (1440px) breakpoints, capture findings into this workstream as a single critique-only update. **No code changes.** Pause for user review before fixing. | No PR — scratchpad only. |
| 04+ | **Per-page fixes**, grouped to keep PRs reviewable. Likely groupings: <br/>• Auth/marketing (`/`, `/login`, `/signup`, `/welcome`, `/reset-password`)<br/>• Dashboard content pages (`/dashboard`, `/dashboard/{modules,domains,theme,settings}`)<br/>• **Page Editor** (dual sidebar — palette + inspector — collapsible, default closed on mobile)<br/>• **Theme editor** (preview panel collapsible, default closed on mobile)<br/>• Admin pages (`/admin`, `/admin/{modules,tenants}`)<br/>• Tenant microsite (`/s/[host]/...` — public artist pages) | Each group its own stacked PR off the previous, per the carry-forward stacking rule. |

Dependencies: 02 unblocks 03 (audit findings already account for the
new sidebar). 04+ all depend on 03 closing.

## Pages inventory (target audit list for slice 03)

Auth / marketing:
- `/` — marketing landing
- `/login`
- `/signup`
- `/welcome` (subdomain picker)
- `/reset-password` + `/reset-password/confirm`
- `/auth/*` (callback — usually transient, skim)

Artist dashboard (under `(shell)`):
- `/dashboard` — overview
- `/dashboard/pages` — pages list
- `/dashboard/modules` — module catalog
- `/dashboard/modules/[slug]` — per-module manage
- `/dashboard/domains` — custom domains
- `/dashboard/theme` — theme editor
- `/dashboard/settings`

Artist dashboard (full-viewport, outside shell):
- `/dashboard/pages/[pageId]` — page builder (canvas + palette + inspector)
- `/dashboard/pages/[pageId]/preview` — preview route

Platform admin:
- `/admin` — overview
- `/admin/modules`
- `/admin/tenants`

Tenant microsites (`s/[host]/...`):
- `/` (artist home)
- arbitrary builder slugs
- module routes (just `/shows` exists in spec; not yet built)

## Ground rules carried forward

From `mvp-surfaces/update_01.md` and the `bootstrap/` archive:

- **Stack PRs, don't pile onto one.** Fix groups are stacked onto the
  sidebar PR's branch, then onto each other. The carry-forward
  feedback memory `feedback_stacked_prs.md` covers the mechanics.
- **Match runtimes when verifying.** Verification runs the actual
  Next.js App Router app (`pnpm dev`), not a separate harness. CSS
  + responsive behaviour vary across runtimes.
- **Workspace packages must be in `apps/web/next.config.ts`'s
  `transpilePackages`** — already true for `@modules-fm/ui`, so
  consuming the shadcn primitive needs no config change.
- **Ground-truth viewport sizes.** 375×812 (iPhone SE) and 390×844
  (iPhone 14) for "mobile"; 768–1023 for "tablet" if any page needs
  it; 1440×900 for desktop. The shadcn `useIsMobile` hook splits at
  768px (`md:` in Tailwind) — match that everywhere.
- **Fix root causes, not symptoms.** A page that overflows on mobile
  usually has a fixed-width child (a wide table, a sticky panel
  with `min-w`); change those, don't `overflow-hidden` them away.

## What changed this update

- `scratchpads/mobile-optimisation/update_01.md` — this file. New
  workstream directory created.

## Decisions made

- **Sidebar PR first, audit second.** Auditing against the old fixed
  sidebar would generate findings the sidebar PR resolves. Cheaper to
  ship the shell change first.
- **Single audit update, not per-page updates.** Faster to review,
  easier to pick priorities. Per-page fixes get their own updates.
- **Default closed on mobile for collapsible panels (page editor
  palette/inspector, theme preview).** Mobile users open them on
  demand; desktop users see them open by default. This matches what
  the user explicitly asked for in the kickoff brief.
- **Not migrating `/admin`.** `/admin/*` already uses a horizontal top
  bar (`AdminNav`), not a sidebar — the existing layout is responsive
  via `flex` + `gap-1`. We'll audit it for mobile but not rebuild it
  unless the audit surfaces a real issue.

## Open questions / blockers

None at kickoff. Slice-specific questions land with their updates.

## State

complete — workstream stood up. Next concrete work is slice 02
(sidebar primitive migration), landing as `update_02.md` in this
directory.

## For the next session

Read `scratchpads/mobile-optimisation/update_01.md` (this file) +
the latest `update_NN.md` in this folder. Sidebar primitive lives at
`packages/ui/src/components/sidebar.tsx`; current dashboard shell
sidebar lives at `apps/web/app/(platform)/dashboard/_components/{sidebar,sidebar-nav}.tsx`
and is consumed from `(shell)/layout.tsx`. The shell uses
`fixed inset-0 overflow-hidden` to contain the document scroll —
that pattern needs to survive the migration (don't reintroduce
document-level scroll). Cmd/Ctrl+B is the shadcn primitive's built-in
toggle shortcut; cookie name is `sidebar_state`, persisted for 7 days.
