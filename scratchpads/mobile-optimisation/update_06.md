# update_06 — Dashboard content overflow fixes (slice 06)

## Goal

The mobile audit (`update_04.md`) flagged two `🔴 critical` overflow
findings for the dashboard:

- **`/dashboard/pages`** — pages-list table overflowed (`scrollWidth`
  447 vs viewport 375). The shadcn `<Table>` primitive wraps in
  `overflow-x-auto`, but the user explicitly rejected that pattern
  ("Pages that are too wide should be fixed so they are mobile-ready
  ... Horizontal scroll on a dashboard is not an acceptable
  compromise"). The "+ New page" button was also clipped on the
  right.
- **`/dashboard/domains`** — `scrollWidth` 618 vs 375. Root cause
  traced live: the DNS records table inside `<DomainConfiguration />`
  (the Vercel Platforms `<DNSTable />` block) has `whitespace-nowrap`
  cells that force ~500px of intrinsic width — once `cname.vercel-dns.com.`
  rendered for `moodflow.ai`, the page's flex/grid sized up to 618px
  to contain it.

Slice 06's job: fold both pages cleanly to mobile, no `overflow-x-auto`
safety net, no responsive utility spaghetti — render a different DOM
on mobile and reuse the existing table on `md:+`.

This slice stacks on PR #59 (`mobile-optimisation/update-05-auth-marketing-mobile`).

## Entry state

- Branch: `mobile-optimisation/update-06-dashboard-overflow-fixes`,
  cut from `mobile-optimisation/update-05-auth-marketing-mobile` at
  HEAD `e0f8466` (slice 05).
- `pnpm typecheck` 11/11 green at entry.
- The existing dashboard shell (slice 02 / PR #56) is the right
  foundation — `<SidebarInset className="h-svh overflow-hidden">`
  clips horizontal overflow at the inset boundary, which made the
  audit's overflow finding silent in the first place. Per the carry-
  forward ground rule, the inset stays as-is; wide children are
  fixed individually.

## What changed

### `apps/web/app/(platform)/dashboard/(shell)/pages/page.tsx`

- Page wrapper padding: `px-8` → `px-4 sm:px-6 md:px-8`. At 375px
  viewport `px-4` (16px each side) gives 343px of content area —
  enough room for the card list to breathe.
- Header: `flex items-start justify-between gap-6` →
  `flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6`.
  On mobile the heading + description stack above the full-width
  `+ New page` button; on `sm:+` (≥640px) the original side-by-side
  layout returns.
- Replaced the single-tree `<Table>` with two trees:
  - **Mobile (`md:hidden`)** — `<ul>` of card links. Each card
    renders icon + title + slug + status pill + dirty pill + last-
    edited timestamp (the same data as the desktop table, just
    stacked). The whole card is the link, matching the desktop
    "click anywhere on the row" affordance.
  - **Desktop (`hidden md:block`)** — the existing `<Table>` layout
    is kept verbatim. No risk to existing desktop behaviour.

### `apps/web/app/(platform)/dashboard/(shell)/domains/page.tsx`

- Page wrapper padding: `px-8` → `px-4 sm:px-6 md:px-8`. Same reason
  as `/pages`.

### `apps/web/app/(platform)/dashboard/(shell)/domains/_components/dns-table.tsx`

- Replaced the single-tree shadcn `<Table>` with two trees:
  - **Mobile (`md:hidden`)** — `<ul>` of per-record cards. Each card
    has four rows (TYPE / NAME / VALUE / TTL) with label-on-left,
    value-on-right + copy button. The VALUE row uses a label-above /
    value-below pattern with `break-all` so long DNS values
    (`cname.vercel-dns.com.`) wrap rather than force horizontal
    width.
  - **Desktop (`hidden md:block`)** — the existing 4-column table is
    kept unchanged.
- Two small internal helpers (`DNSRecordRow`, `DNSRecordValueBlock`)
  factor the mobile cell pattern. Kept inline (not exported) — they
  are render-helpers for this one component, not reusable building
  blocks.

## Decisions made

- **Render mobile and desktop as separate trees, not responsive
  utilities on a single tree.** The user's audit decision §3 said
  the page builder may fork a mobile component; the same logic
  applies here at a smaller scale. Trying to coerce a `<table>` into
  a card list with `block sm:table-row` etc. is the "tailwind
  spaghetti" the user explicitly wants to avoid. Two trees is more
  HTML, but the diff is local and the desktop path is unchanged.
- **Did not modify `packages/ui/src/components/table.tsx`.** The
  shadcn `<Table>`'s `overflow-x-auto` wrapper is the right default
  for tables generally; removing it would punish every consumer for
  one page's needs. The fold lives at each callsite that has a
  mobile case.
- **Did not touch `<DomainsList />`'s CardHeader.** Initially
  changed `flex-row items-center justify-between` →
  `flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`.
  Reverting because shadcn `CardHeader` has `display: grid` with
  `grid-rows-[auto_auto]` baked in — `flex-row` was a no-op already,
  and the grid layout was stacking title-then-button on every
  viewport. Adding `flex-col` was a no-op too, just `gap-3` would
  have been the only effective change. Better to leave the file
  untouched and revisit the CardHeader pattern in a polish slice if
  the desktop layout is later flagged.
- **Did not touch `<CustomDomain />`.** The form uses `@sm:flex-row`
  (container query) for input + Save button. At 311–343px content
  area on mobile, the form's `@container` resolves below `@sm`
  (24rem = 384px), so the inputs already stack vertically. Working
  as intended.
- **`/dashboard/pages` mobile cards put status / last-edited on the
  same row as a footer.** Saves vertical space; the status pill and
  dirty pill take the left, the timestamp goes to the right via
  `ml-auto`. Pattern used elsewhere in the dashboard for compact
  mobile rows.

## Verification

- `pnpm typecheck` — 11/11 green (`@modules-fm/web` cache miss
  confirms the change was rebuilt and typecheckd).
- Live preview at 375×812 mobile:
  - `/dashboard/pages` — header stacks, two row cards (Home, About)
    render, no horizontal overflow. `+ New page` button full-width
    below header.
  - `/dashboard/domains` — `documentElement.scrollWidth` 375 (down
    from 618 pre-edit). `div.mx-auto.max-w-4xl` clientWidth /
    scrollWidth both 375. Custom Domain card visible with Save
    below input. The pending `moodflow.ai` row's DNS records render
    as four-row stacks (TYPE / NAME / VALUE / TTL) with copy
    buttons; `Verify now` + `Refresh` buttons fit on one row at the
    bottom.
- Live preview at 1440×900 desktop:
  - `/dashboard/pages` — original 4-column table layout preserved
    with sticky `+ New page` on the right.
  - `/dashboard/domains` — original table layout for DNS records
    preserved.

## Open questions / blockers

None. There's a pre-existing hydration warning on
`<CreatePageDialog>` (Radix Dialog server/client `aria-controls` ID
mismatch) that surfaces in the dev console — unrelated to this
slice; it's a known Radix + Next.js 15 dev-mode quirk. Worth a
follow-up if it persists in production.

## State

complete — diff scoped to 3 files, mobile fits cleanly, desktop
unchanged. Ready to push as a stacked PR off slice 05 (PR #59).

## For the next session

Read `update_01.md` (workstream kickoff), `update_04.md` (audit +
decisions), `update_05.md` (auth/marketing safe-center), this file.

Slice 07 is **admin pages** — `/admin`, `/admin/modules`,
`/admin/tenants`. The audit ground rule (user decision §4) said the
horizontal `<AdminNav>` bar should fold to a hamburger
`<DropdownMenu>` on mobile. Module + tenant rows that use horizontal
flex (`Title · slug · status · action`) need `flex-col sm:flex-row`
folds — same `flex-col sm:flex-row` pattern used in this slice's
`/dashboard/pages` header.

Cut a new branch off this one:
`mobile-optimisation/update-07-admin-mobile`.

Branch lineage: PR #56 (shell) → PR #57 (theme mobile) → PR #58
(audit) → PR #59 (auth/marketing safe-center) → this slice (#60?) →
slice 07 next.

### Tip carried forward (Card primitive's CardHeader is grid)

shadcn's `<CardHeader>` uses `display: grid` with
`grid-rows-[auto_auto]` baked into its base classes. Adding
`flex-row` / `flex-col` to its `className` prop is a no-op because
those don't change `display`. To re-flow CardHeader content
horizontally vs. vertically, either:
- override with an explicit display class (`grid-flow-col` / `flex`),
- restructure the children, or
- move the action element outside CardHeader (use the `<CardAction>`
  slot, which the primitive already wires up to a `1fr_auto` grid
  column when present).
