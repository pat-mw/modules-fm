# update_07 — Admin pages mobile (slice 07)

## Goal

The mobile audit (`update_04.md`) flagged all three admin pages
`🔴 critical`:

- `<AdminNav>` top bar — horizontal nav (`admin · modules.fm ·
  Overview · Modules · Tenants · Back to dashboard`) measured
  ~600px scrollWidth at 375px viewport. "Back to dashboard" hidden,
  Tenants/Modules partially clipped.
- `/admin/modules` rows — same nav overflow + each module row used a
  horizontal flex (`Name · slug · Status dropdown · Update button`)
  that squeezed the description column to one-word-per-line.
- `/admin/tenants` rows — same nav overflow + tenant names wrapping
  to two visual lines (`Demo / Artist`) because the right side ate
  too much horizontal space.

Per user decision §4 (`update_04.md`): "Convert the horizontal top-
bar nav to a `<DropdownMenu>` triggered by a hamburger icon on
mobile." Module + tenant rows fold via `flex-col sm:flex-row`.

This slice stacks on PR #60 (slice 06).

## Entry state

- Branch: `mobile-optimisation/update-07-admin-mobile`, cut from
  `mobile-optimisation/update-06-dashboard-overflow-fixes` at HEAD
  `b063cad` (slice 06).
- `pnpm typecheck` 11/11 green at entry.
- `<AdminNav>` was already a client component (`'use client'`) —
  needed for the `usePathname()` active-state hook. Adding
  `<DropdownMenu>` fits the existing pattern.

## What changed

### `apps/web/app/(platform)/admin/_components/admin-nav.tsx`

Full rewrite of the header layout. Three mobile-aware bands now
share one row:

- **Logo (`admin · modules.fm`)** — visible at all breakpoints; the
  `modules.fm` text uses `hidden sm:inline` so the badge alone
  shows at 375px while the full wordmark returns at `sm:+`.
- **Desktop nav (`hidden md:flex`)** — the existing 3-link nav
  (`Overview / Modules / Tenants`) only renders at `md:+` (≥768px).
- **Desktop "Back to dashboard"** — `hidden md:inline-flex`. The
  `ml-auto` lives on this link so it pushes itself to the right
  edge when visible.
- **Mobile hamburger** — `md:hidden`, `<DropdownMenu>` triggered by a
  `<Menu />` icon `<Button variant="ghost" size="icon">`. Same
  `ml-auto` pattern. Dropdown content reuses the `ITEMS` array via
  `<DropdownMenuItem asChild>` + `<Link>` (so Next.js client
  navigation still works), with the active item highlighted via the
  same `bg-accent text-accent-foreground` class as desktop. A
  separator and "Back to dashboard" item complete the menu.

Header padding now folds: `px-8` → `px-4 sm:gap-6 sm:px-6 md:px-8`
with the gap also stepping down on mobile so the badge + hamburger
sit comfortably together.

### `apps/web/app/(platform)/admin/page.tsx`

Page wrapper padding only: `px-8` → `px-4 sm:px-6 md:px-8`. Body
content (the two summary cards) was already responsive via the
existing `grid gap-4 sm:grid-cols-2`.

### `apps/web/app/(platform)/admin/modules/page.tsx`

- Page wrapper padding fold (same).
- Row layout: `<li className="flex items-start gap-4 p-4">` →
  `flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-4`.
  Description block now stacks above the actions on mobile and the
  actions row gets full width below. Side-by-side returns at `sm:+`.
- Inner badge row: `flex items-center gap-2` → `flex flex-wrap
  items-center gap-2`. The five tokens (name, slug, version,
  category, status) wrap to multiple lines on narrow viewports
  instead of squeezing the description.

### `apps/web/app/(platform)/admin/tenants/page.tsx`

Same two changes as modules — page padding fold + row + inner badge
row. Tenant name no longer wraps mid-word because the row stacks
vertically on mobile.

## Decisions made

- **DropdownMenu over Sheet for the mobile nav.** Three nav items +
  one back-link is too small for a full off-canvas Sheet. The
  shadcn `<DropdownMenu>` lands inline near the trigger, matches
  the existing pattern used in `theme/inline-site-preview-panel.tsx`
  and `pages/[pageId]/block-card.tsx`, and doesn't add a backdrop /
  scroll-lock that would feel heavyweight for a 4-item menu.
- **Did not fork a mobile component.** The user's audit decision §3
  said the page builder may fork a mobile component for its three-
  pane layout. The admin nav is a single-row layout; a few
  responsive utilities + one extra dropdown component is a clean
  fit. Forking would be overkill.
- **Active state in the dropdown matches the desktop nav.** Same
  `bg-accent text-accent-foreground` class via `cn()` conditional —
  the user sees the same affordance whether mobile or desktop.
- **`Menu` icon, not `MoreHorizontal`.** Hamburger is the universal
  mobile-nav glyph. `MoreHorizontal` reads as "more actions on
  this row," which is the wrong mental model.
- **Reused `ITEMS` array for both desktop nav + dropdown menu.**
  Single source of truth for routes/labels/icons. If a fourth admin
  page lands later, both render paths pick it up automatically.

## Verification

- `pnpm typecheck` — 11/11 green.
- Live preview at 375×812 mobile:
  - `/admin` — hamburger top-right, two stacked summary cards,
    nothing clipped. Dropdown opens with Overview / Modules /
    Tenants / ─── / Back to dashboard, active state on Overview.
  - `/admin/modules` — Hero + Links rows render with badges
    wrapping (`Hero hero v1 content Active`), description below,
    full-width Status select + Update row beneath. No overflow.
  - `/admin/tenants` — Demo Artist / monsta / patmw rows. Each
    shows name + slug + status badge wrapping; created date
    underneath; Suspend button left-aligned full row beneath.
- Live preview at 1440×900 desktop:
  - `/admin` — original `admin · modules.fm · Overview · Modules ·
    Tenants · Back to dashboard` top bar; summary cards as a
    2-column grid.
  - `/admin/modules` — original layout: name + badges left,
    description below, Status select + Update on right.
  - `/admin/tenants` — original layout: name + slug + badge left,
    Suspend on right.

## Open questions / blockers

None.

## State

complete — 4 files changed (admin-nav rewrite + 3 small page
edits). Mobile fits cleanly, desktop unchanged. Ready to push as
stacked PR off PR #60.

## For the next session

Read `update_01.md` (workstream kickoff), `update_04.md` (audit +
decisions), `update_05.md` (auth/marketing safe-center),
`update_06.md` (dashboard overflow folds), this file.

Slice 08 is **page builder mobile UX** — `/dashboard/pages/[pageId]`.
This is the heaviest slice in the workstream. Per user decision §3
in `update_04.md`: drawers are the chosen pattern, and the user is
fine with forking a dedicated mobile component (rather than
wrestling tailwind variants onto the existing three-pane builder).
The palette + inspector should drawer in/out, default-closed on
mobile. The top bar (`Home / · Preview · Open live · Publish`) also
needs to fold.

Cut a new branch off this one:
`mobile-optimisation/update-08-page-builder-mobile`. Open as
stacked PR off the slice 07 PR.

Branch lineage: PR #56 (shell) → PR #57 (theme) → PR #58 (audit) →
PR #59 (auth/marketing) → PR #60 (dashboard overflow) → this slice
(#61?) → slice 08 next.

### Tip carried forward (DropdownMenuItem with asChild + Link)

Radix `DropdownMenu.Item` (re-exported by shadcn as
`<DropdownMenuItem>`) supports `asChild` to render its children as
the slot. Pair it with Next.js `<Link>` to keep client-side
navigation:

```tsx
<DropdownMenuItem asChild>
  <Link href={item.href} aria-current={active ? 'page' : undefined}>
    <Icon className="size-4" />
    {item.label}
  </Link>
</DropdownMenuItem>
```

The `aria-current` carries through, keyboard navigation works, and
the styling utilities (`bg-accent`, etc.) compose via the `<Link>`'s
className. Needed when collapsing a horizontal nav into a dropdown
on mobile.
