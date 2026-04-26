# update_08 — Page builder mobile (slice 08)

## Goal

The biggest mobile fold in the workstream. The page builder at
`/dashboard/pages/[pageId]` is a full-viewport three-pane horizontal
flex (`Palette 280px | Canvas flex-1 | Inspector 360px`) — at 375px
viewport, palette ate the screen and the canvas + inspector were
unusable. Audit (`update_04.md`) flagged this `🔴 critical`. User
decision §3: drawers, possibly a dedicated mobile component, no
"tailwind spaghetti" on the existing three-pane.

This slice keeps the existing components (`Palette`, `Canvas`,
`Inspector`, `TopBar`) — they're already context-driven and
reusable — and adds a mobile shell that branches the layout via
`useIsMobile()`:

- Mobile: canvas full-width + a "+ Add block" FAB + Vaul `<Drawer>`s
  for palette and inspector + dialogs converted to a new responsive
  `<DialogDrawer>`.
- Desktop: unchanged three-pane.

This slice stacks on PR #61 (slice 07).

## Entry state

- Branch: `mobile-optimisation/update-08-page-builder-mobile`, cut
  from `mobile-optimisation/update-07-admin-mobile` at HEAD `9d43341`
  (slice 07).
- `pnpm typecheck` 11/11 green at entry.
- All page-builder components read state from `BuilderContext` —
  no prop drilling. `<Sheet>` and `<Drawer>` (vaul) primitives both
  available in `packages/ui`. The `useIsMobile()` hook (768px) is
  already used by the dashboard sidebar.

## What changed

### Mobile shell (new) — `_components/builder.tsx`

`<Builder>` now branches: desktop renders the existing three-pane
flex; mobile renders `<BuilderMobile>` (an inline component in the
same file).

`<BuilderMobile>` composition:

- `<Canvas>` fills the viewport (passes `onConfigureBlock` callback).
- A floating "+ Add block" `<Button>` (`fixed right-4 bottom-4 z-30`)
  opens the palette drawer.
- Two Vaul `<Drawer>`s, both `direction="bottom"` `h-[80vh]`:
  - **Palette drawer** — controlled by `paletteOpen` state. Reuses
    `<Palette>` with the new `onBlockAdded` prop. After a block is
    added, palette closes and inspector opens.
  - **Inspector drawer** — controlled by `inspectorOpen` state.
    Reuses `<Inspector>`. Closing the drawer clears the selection
    so re-tapping the same block fires a fresh select event.

Selection / drawer wiring:

- Tap a block on the canvas → highlight + toolbar (no auto-open).
- Tap the toolbar's **Edit** button → opens inspector drawer.
- Tap the same block twice → opens inspector drawer (shortcut path).
- Add from palette → palette closes, inspector opens for the new
  block.
- Close inspector → selection cleared.

### Block-card toolbar redesign — `_components/block-card.tsx`

Audit critique #2 (touch targets) and the user's intervention on
selection-vs-edit ergonomics drove this redesign:

- **Tap on canvas no longer auto-opens the inspector.** Selection is
  silent — block highlight + visible toolbar.
- **Toolbar promoted from kebab to inline icons:** ↑ Move up, ↓ Move
  down, ⎘ Duplicate, 🗑 Delete are all direct buttons (with disabled
  state for first/last). The kebab menu is gone on every viewport.
- **New mobile-only "Edit" button** (Pencil icon + label,
  `bg-primary text-primary-foreground`) at the right of the toolbar
  — the explicit affordance to open the inspector drawer. Renders
  only when `onConfigure` prop is passed (BuilderMobile sets it).
- **Mobile touch targets** sized to 36×36px (`size-9`), desktop kept
  at the original ~20×20 (size-3 + p-1) for compactness. Edit button
  is `h-9 px-3` for easy tap.
- **Toolbar position** — `position: sticky top-2` on mobile so the
  toolbar stays visible while scrolling tall blocks (the hero is
  ~600px on mobile; before, the toolbar was off-screen above once
  scrolled). Desktop keeps `position: absolute bottom-full` so it
  floats above the card without consuming vertical space.
- **HERO module pill** hidden on mobile (`md:inline`) — the inspector
  header carries the same label and the toolbar needs the horizontal
  budget.

### Top bar fold — `_components/top-bar.tsx`

Audit + user feedback: at 375px the bar was overflowing past the
viewport. New layout:

- Padding: `px-3 sm:px-4`. Gap: `gap-2 sm:gap-3`.
- Save status indicator: kept inline; on mobile it shrinks to right
  side instead of `flex-1` centered.
- Preview + Open live: `hidden md:inline-flex`. On mobile they live
  in a kebab `<DropdownMenu>` along with a new "Page settings" item.
- Page settings gear: `hidden md:inline-flex`. Mobile users tap the
  kebab → "Page settings" menu item (which controls the same
  `<DialogDrawer>` instance).
- The `<PageSettingsDialog>` was refactored to controlled mode
  (accepts `open` / `onOpenChange` props) so the same dialog can be
  opened from the desktop gear button OR the mobile kebab item.

### Page picker compaction — `_components/page-picker.tsx`

- Title truncates at `max-w-[7rem]` on mobile (no truncation desktop).
- Slug span (`/`, `/about`) hidden on mobile — picker dropdown still
  shows full slugs. Saves ~30px on the bar.

### Dirty banner — `_components/dirty-banner.tsx`

- Position: `bottom-20 md:bottom-4` on mobile so it sits above the
  FAB instead of overlapping it.
- Text compaction: full "You have unsaved local changes. Edits stay
  on this device until you save." → just "Unsaved changes" on
  mobile (`hidden sm:inline` swap).
- `max-w-full` so the pill respects narrow viewports.

### `<DialogDrawer>` — new responsive primitive
**`packages/ui/src/components/dialog-drawer.tsx`** (new file)

Compound component that mirrors shadcn's `<Dialog>` API but renders
as a centered `<Dialog>` on desktop and a bottom-anchored Vaul
`<Drawer>` on mobile. Internal context lets `<DialogDrawerContent>`,
`<DialogDrawerHeader>`, `<DialogDrawerTitle>`, etc. all check the
breakpoint once at the Root and dispatch consistently.

Documentation: `apps/docs/content/docs/ui-components.mdx` (new doc,
added to `meta.json`).

Migrated to use it (this slice):

- `_components/page-settings-dialog.tsx` — settings form for title /
  slug / unpublish / delete.
- `_components/conflict-prompt.tsx` — server-conflict resolution
  prompt.

### Inspector + Palette — minimal changes

Both got `w-full md:w-[280|360px] md:border-{r|l}` so they fill the
Drawer container on mobile and keep their fixed widths inside the
desktop three-pane. Palette also got an optional `onBlockAdded`
prop; Inspector unchanged in API.

## Decisions made

- **Branched layout via `useIsMobile()`, did not fork the
  components.** `<Palette>`, `<Canvas>`, `<Inspector>` already
  consume `BuilderContext` — they're context-aware and reusable.
  The mobile shell wraps them in drawers via state. No new
  per-component duplication.
- **Vaul `<Drawer>` over `<Sheet>` for the palette + inspector.**
  First pass landed on `<Sheet>` (radix Dialog-based, side-anchored).
  After user feedback, swapped to `<Drawer>` `direction="bottom"` —
  more native mobile feel, visible drag handle, swipe-to-dismiss
  gesture.
- **Selection ≠ edit-mode.** First pass auto-opened the inspector on
  block tap. User pushed back: "as soon as i click the drawer opens
  ... the duplicate/delete actions arent reachable." Fix: tap to
  highlight only. Edit button (or second tap on same block) opens
  inspector.
- **Sticky toolbar on mobile, absolute on desktop.** Audit critique
  #1: tall blocks pushed the floating toolbar off-screen. Sticky
  in-flow positioning solves it without changing desktop hover-and-
  show pattern.
- **Created `<DialogDrawer>` instead of porting each dialog.** User
  request: "create a component 'DialogDrawer' that automatically
  switches between dialog & drawer depending on the breakpoint."
  Compound API mirrors shadcn `<Dialog>` so callers swap imports +
  rename component prefixes; no JSX restructure.
- **Top bar gear → kebab on mobile.** Required refactoring
  `<PageSettingsDialog>` to controlled state so both the desktop
  gear button and the mobile kebab item open the same dialog.

## Verification

- `pnpm typecheck` — 11/11 green.
- Live preview at 375×812 mobile:
  - Top bar fits (no overflow): ← / Home picker / Update live /
    kebab. Save status icon-only when saving.
  - FAB visible bottom-right; "+ Add block" labelled.
  - Tap block → toolbar appears above it: ⠿ ↑ ↓ ⎘ 🗑 Edit. All ≥36px
    hit targets.
  - Tap Edit → bottom drawer slides up, drag handle visible, hero
    editor inside.
  - Add from palette → palette drawer closes, inspector drawer
    opens with the new block.
  - Tap selected block again → inspector opens (shortcut).
  - Page settings: kebab → Page settings → bottom drawer opens
    (`data-slot="drawer-content"`, no `data-slot="dialog-content"`).
  - Dirty banner: sits at `bottom-20`, doesn't overlap FAB. Compact
    "Unsaved changes" copy.
- Live preview at 1440×900 desktop:
  - Three-pane layout intact: palette 280 + canvas 800 + inspector
    360 = 1440.
  - Toolbar: ↑ ↓ ⎘ 🗑 (no Edit button — `onConfigure` undefined).
  - Page settings: gear opens centered Dialog
    (`data-slot="dialog-content"`, no `data-slot="drawer-content"`).

## Open questions / blockers

None. The session also surfaced a follow-up:

**Pinned: migrate all `<Dialog>` usages app-wide to `<DialogDrawer>`.**
The user wants all dialogs (not just the page builder) to swap to
the responsive primitive in a future session — this slice covers the
two dialogs *on the page builder*. See documentation in
`apps/docs/content/docs/ui-components.mdx` for usage guidance.
Candidates outside this slice: `(shell)/pages/_components/create-page-dialog.tsx`,
any block editor dialogs, admin tooling dialogs. Audit and migrate
in a future workstream slice.

## State

complete — page builder is mobile-usable, both responsive modes
verified, `<DialogDrawer>` shipped as a reusable primitive with
docs. Ready to push as stacked PR off PR #61.

## For the next session

Read `update_01.md` (workstream kickoff), `update_04.md` (audit +
decisions), `update_05.md` through `update_07.md` for slice context,
this file (`update_08.md`).

Slice 09 (the workstream's last) is **cross-cutting hygiene** —
optional polish per the audit:

- Tenant-microsite headline scaling (`text-4xl md:text-5xl`).
- Focus-ring cleanup on dashboard cards (audit `🟢` finding).
- Any other minor polish.

Plus the **pinned follow-up: migrate the rest of `<Dialog>` usages
to `<DialogDrawer>`** — see `update_08.md` Open questions. This is
likely a separate slice or a parallel cleanup.

Cut a new branch off this one:
`mobile-optimisation/update-09-cross-cutting-polish` (or split into
two branches: one for hygiene, one for the dialog-drawer migration).

Branch lineage: PR #56 (shell) → PR #57 (theme) → PR #58 (audit) →
PR #59 (auth/marketing) → PR #60 (dashboard overflow) → PR #61
(admin mobile) → this slice (#62?) → slice 09 next.

### Tip carried forward (DialogDrawer)

When porting an existing `<Dialog>` to `<DialogDrawer>`:

1. Swap the import: `from '@modules-fm/ui/components/dialog'` →
   `from '@modules-fm/ui/components/dialog-drawer'`.
2. Rename each component: `Dialog → DialogDrawer`, `DialogContent →
   DialogDrawerContent`, etc.
3. Keep the `open` / `onOpenChange` props as-is.
4. Keep the body (form, content) as-is — the wrapper handles the
   responsive swap.

If the existing dialog has a built-in `<DialogTrigger>`, decide
whether to keep that pattern or refactor to controlled state (the
`<PageSettingsDialog>` migration in this slice did the latter so
the same dialog could be opened from two different triggers).
