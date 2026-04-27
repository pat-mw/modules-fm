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

## Fix-up (post-merge of slice 08 first push, same branch)

Live mobile testing surfaced three regressions on PR [#62](https://github.com/pat-mw/modules-fm/pull/62)
that were addressed as a single fix-up commit on the same
`mobile-optimisation/update-08-page-builder-mobile` branch (no new
slice — small amendments to the same seam).

### Issues + root causes

1. **Hero block crash on empty `headline`.** The Hero schema
   requires `z.string().min(1)`. Two render-time call sites
   (`inspector.tsx:78`, `block-card.tsx:202`) ran `def.schema.parse`
   on every keystroke. As soon as the user cleared the headline, the
   `ZodError` propagated to the root error boundary at
   `apps/web/app/error.tsx`. The corrupt local draft persisted in
   localStorage (the row schema stores `config: z.record(z.string(),
   z.unknown())`, so structurally it was fine), so reload re-fired
   the crash. Only clearing browser storage recovered.
2. **Vaul `<Drawer>` slides above the viewport on keyboard open.**
   Vaul's `repositionInputs` defaults to `true` (verified at
   `node_modules/vaul/dist/index.mjs:879`). Combined with a
   bottom-anchored, `h-[80vh]` drawer and an input near the top of
   its content, Vaul's translate-to-fit logic over-corrects and
   pushes the drawer above the visible viewport. When the keyboard
   closes, the drawer stays in the broken position until manually
   dragged down.
3. **`Tooltip must be used within TooltipProvider`.** The Links
   block editor (`packages/modules/src/links/blocks/link-tree/Editor.tsx:296-313`)
   uses `<Tooltip>`. The page builder route lives outside the
   dashboard `(shell)` group, so it didn't inherit the sidebar's
   `TooltipProvider` (the only one mounted in the repo). React
   context propagates through portals, so a single provider above
   `Builder` covers desktop + mobile + Vaul drawers.

### Fixes

- **`safeParseBlockConfig` helper** at
  `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/parse-config.ts`
  (new file). Falls back to the raw config cast to the schema's
  inferred type when `safeParse` fails. `inspector.tsx:78` and
  `block-card.tsx:202` now call this instead of `.parse()`. Save-time
  validation continues to live server-side in `commitPageDraft`,
  unchanged. The block Editor / Render contracts type their
  `config` prop as the parsed shape, but in practice tolerate
  in-progress empty values; the cast acknowledges that gap rather
  than papering over it with try/catch around every render.
- **Drawer autosize on `dvh`** (revised — see "Revision" below).
  The first attempt set `repositionInputs={false}` as a wrapper
  default, which short-circuited Vaul's keyboard handling entirely.
  That worked for low-input drawers (Hero — 3 fields) but fights
  the library and would feel wrong on a tall inspector where the
  focused input could end up under the keyboard with no
  repositioning to rescue it. The actual root cause was the *fixed*
  `h-[80vh]` on `<DrawerContent>`: Vaul's reposition logic measures
  the drawer with `getBoundingClientRect()`, and a hard 80% viewport
  height with an input near the top forces a translate so large the
  drawer's top edge ends up well above the viewport. With
  `<DrawerContent className="max-h-[80dvh]">`, the drawer's height
  matches its content (capped at 80% of the dynamic viewport — which
  shrinks when the keyboard opens), and Vaul's default
  `repositionInputs={true}` does the right thing: short drawers
  don't need to translate at all; tall drawers cap at 80dvh and the
  inspector's existing `flex-1 overflow-y-auto` body scrolls the
  input into view inside the drawer.
- **`<TooltipProvider delayDuration={0}>`** wrapping the `Builder`
  return in `_components/builder.tsx`. Wraps `BuilderProvider` (not
  inside it) so `TopBar`, `DirtyBanner`, `ConflictPrompt`, and any
  future block editor share the provider. `delayDuration={0}`
  matches the sidebar's existing convention.

### Files changed

- **new** `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/parse-config.ts`
- `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/inspector.tsx` (line 78 swap)
- `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/block-card.tsx` (line 202 swap)
- `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/builder.tsx` (TooltipProvider wrap + `h-[80vh]` → `max-h-[80dvh]` on both drawers)
- `packages/ui/src/components/drawer.tsx` (no behavioural change in the final form — wrapper stays a pass-through)
- `packages/ui/src/components/dialog-drawer.tsx` (`max-h-[92vh]` → `max-h-[92dvh]` for keyboard-aware viewport)
- **new** `scratchpads/mobile-optimisation/verification-outstanding.md`
- this file (Fix-up + Revision sections)

### Revision (second fix-up commit) + scroll fix (third)

User push-back after the first fix-up: "setting `repositionInputs`
to `false` is the wrong approach — isn't this property supposed to
handle this for us? Then instead of having a fixed-height drawer
we allow autosizing?" Correct read.

Reverted the wrapper-level `repositionInputs={false}` default —
`packages/ui/src/components/drawer.tsx` is back to a pass-through.
Vaul's `repositionInputs={true}` default is the canonical pattern
and the library should own keyboard avoidance.

The actual cause of the over-translate was the *fixed* height on
`<DrawerContent>`. Vaul's reposition logic measures the drawer with
`getBoundingClientRect()`; with `h-[80vh]` (a hard 80% viewport
height) and an input near the top of the drawer's content, Vaul
translates the drawer up far enough to put the input at viewport
center, which pushes the drawer's top edge well above the visible
viewport.

Replacement: autosize content + dynamic-viewport cap.

- `<DrawerContent className="h-[80vh]">` →
  `<DrawerContent className="max-h-[80dvh]">` on both
  `BuilderMobile` drawers (palette + inspector).
- `max-h-[92vh]` → `max-h-[92dvh]` on `DialogDrawerContent` (mobile
  branch) for the same reason.

What this gives:
- Short content (Hero — 3 fields): drawer is short, Vaul has nothing
  to translate.
- Tall content (Links — many rows, future modules): drawer caps at
  80dvh, the inspector's `flex-1 overflow-y-auto` body scrolls the
  focused input into view inside the drawer.
- `dvh` instead of `vh`: when the keyboard opens, `dvh` shrinks
  with the visual viewport (iOS Safari + Chrome Android both honor
  it), so the cap matches the *available* viewport rather than the
  pre-keyboard one.

This is the canonical Vaul pattern and matches what the user's gut
was pointing at.

#### Scroll fix follow-up (third + fourth fix-up commits)

User report after applying the autosize+dvh revision: short content
worked, but tall content (Links inspector with several rows) **did
not scroll** — the user couldn't reach the "Add link" button at the
bottom; the content just got clipped past the viewport.

Root cause: a slice 08 incomplete migration. The inspector's
**with-block** branch (`inspector.tsx:53`) was missing the
responsive `h-full w-full md:` height/width pattern its **empty
state** branch (line 33) already had. Specifically the with-block
aside was `flex w-[360px] shrink-0 flex-col border-l` — fixed
desktop width, no height management. Without `h-full`, the aside's
height tracked its content (header + body), and the body's
`flex-1 overflow-y-auto` had no constrained parent height to
trigger inner scrolling. The aside grew taller than the drawer's
`max-h-[80dvh]` cap and the overflow was simply clipped past the
viewport bottom.

Aligned the with-block aside with the empty-state pattern, plus
added `min-h-0` to make flex shrinking work for the scrollable
body. Also added `min-h-0` to Palette's aside + body and to
PageOutline's body for the same reason — they have the right outer
shape but were vulnerable to the same min-content-blocks-shrink
flex gotcha.

Files touched in the third fix-up:
- `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/inspector.tsx` — with-block aside now matches the empty-state's `h-full min-h-0 w-full md:w-[360px] md:border-l`; body is `min-h-0 flex-1 overflow-y-auto`.
- `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/palette.tsx` — `min-h-0` added to the aside and to the BlocksTab body.
- `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/page-outline.tsx` — `min-h-0` added to the scroll body.

`min-h-0` is the standard CSS fix for "flex item with overflow-y-auto
inside a flex column doesn't actually scroll": flex items default to
`min-height: auto` (= min-content), which prevents flex-shrink from
shrinking them below their intrinsic content size. With `min-h-0`,
flex-1 can actually claim its allocated flex space and the
overflow-y-auto kicks in.

**Still didn't scroll** after the third fix-up. User confirmed:
"i can't add more than 4 links because i lose the button and i
can't scroll to it". Fourth fix-up identified the actual culprit:
**unconditional `shrink-0`** on the aside.

The aside renders in two parents with opposing flex axes:
- Desktop three-pane: `<div className="flex flex-1 overflow-hidden">`
  is a flex **row**. `shrink-0` correctly prevents the aside from
  shrinking below its `w-[360px]` width.
- Mobile drawer: `<DrawerContent>` is a flex **column**. `shrink-0`
  prevents the aside from shrinking *vertically* — exactly what we
  need for the drawer's `max-h-[80dvh]` cap to bind. Without
  shrink, the aside grew to its full content height; the body
  inside (`flex-1 overflow-y-auto`) was given that full height as
  its allocated flex space, so it never overflowed and never
  scrolled. The drawer cap clipped the visual but not the layout
  — the Add link button sat below the viewport unreachable.

Fix: move `shrink-0` behind `md:` so it only applies on the desktop
row, plus replace `h-full` with `flex-1` so the aside actually
claims the column's available height on mobile (and `md:flex-none`
on desktop to restore the `flex: 0 0 auto` shape that pairs with
the fixed 360px width).

Final inspector with-block aside:
```
border-border bg-card flex w-full min-h-0 flex-1 flex-col md:w-[360px] md:flex-none md:border-l
```

Same pattern applied to Palette's aside (which had the identical
shape and would have shown the same bug for a busy module catalog
or long page outline).

Files touched in the fourth fix-up:
- `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/inspector.tsx` — with-block aside switched to `flex-1` mobile / `md:flex-none` desktop, dropped unconditional `shrink-0`.
- `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/palette.tsx` — same pattern.

### Verification

- `pnpm typecheck` — 11/11 green (both fix-ups) ✅
- **Live mobile preview** (375×812 with real keyboard): **owed.**
  Recorded in `scratchpads/mobile-optimisation/verification-outstanding.md`
  with the full checklist for issues 1, 2 (mobile-only — needs both
  short *and* tall inspector cases now), and 3.
  Reasons live verification didn't run in-session: the worktree's
  active env points at cloud Supabase, which combined with Turbopack
  HMR rebuilds made the dev preview navigation flaky enough that
  the page builder route would intermittently 401 on the
  `tenants.listMine()` call before the inspector flow could be
  exercised. The user re-tested the first fix-up on a real phone
  and confirmed it worked for short content; the revision to
  autosize+`dvh` is a more correct architecture but inherits the
  same "needs a real keyboard to verify" requirement.

### Vaul keyboard restore — patch upstream Vaul (fifth fix-up)

After the scroll fix in (4), live mobile testing surfaced one more
issue: "sometimes when i focus on an input and then defocus, the
size to which the drawer compacts to is smaller than it was before
i focused. This is not the expected behaviour. It should snap down
back to the maximum height."

Web search turned up an exact match — open Vaul issues:
- [#538 — Height not restored to initial when keyboard closes in Android](https://github.com/emilkowalski/vaul/issues/538)
- [#514 — Drawer doesn't reposition after blurring text input](https://github.com/emilkowalski/vaul/issues/514)
- [#503 — Drawer does not reposition to bottom of the screen when using input in IOS](https://github.com/emilkowalski/vaul/issues/503)

Upstream fix: [PR #539 — Fix Height not restored to initial when keyboard closes in Android](https://github.com/emilkowalski/vaul/pull/539).
Open and unmerged at time of writing. Vaul on npm (1.1.2, last
published Dec 2024) does not have it.

Initial workaround attempt (and the community's stated workaround
in #503's comments) was `repositionInputs={false}` — opt out of
Vaul's keyboard handling entirely and rely on `dvh` + browser
scroll-into-view. User's correct push-back: "Our workaround is
ugly. If PR #539 truly fixes it, I'd rather you actually patch
this solution using a patch in this project. And then let vaul
natively handle it."

So instead of the per-call-site opt-out, **applied PR #539's diff
to `vaul@1.1.2` via `pnpm patch`**. The generated patch lives at
`patches/vaul@1.1.2.patch` (referenced from `package.json`'s
`pnpm.patchedDependencies`). Two changes mirroring the upstream
PR exactly:

1. Add an `isAndroid()` helper next to `isMobileFirefox()` in the
   compiled `dist/index.mjs` and `dist/index.js`.
2. Change `else if (!isMobileFirefox())` →
   `else if (!isMobileFirefox() && !isAndroid())` on the
   height-restore branch in the visualViewport handler — same
   skip Mobile Firefox already had.

That removes the broken Android height-restore call, letting the
browser handle the natural viewport restoration when the keyboard
hides. Vaul still owns keyboard repositioning everywhere else
(`repositionInputs={true}` is back to its default; no opt-out at
the call site).

Once PR #539 lands upstream and we bump Vaul, the `patches/vaul@*`
file can be deleted along with the `patchedDependencies` entry —
`pnpm install` will fail noisily if the patch no longer applies,
which is the natural reminder.

## State

complete (code) — five fix-up commits pushed to branch
`mobile-optimisation/update-08-page-builder-mobile`:
1. graceful block edits + initial drawer keyboard + tooltip provider
2. drawer keyboard re-revision (autosize + dvh)
3. inner-scroll attempt (`min-h-0` + matching aside structure) — insufficient
4. inner-scroll actual fix (replace unconditional `shrink-0` with `md:flex-none`; mobile aside flexes inside the drawer column)
5. patch Vaul (PR #539) so Android height-restore on keyboard-close skips the buggy code path; Vaul native keyboard handling stays on

Live mobile re-verification still owed before merging PR [#62](https://github.com/pat-mw/modules-fm/pull/62);
checklist in `verification-outstanding.md`. With the patch + the
prior structural fixes in place, tall inspectors should now
(a) cap at 80dvh, (b) scroll their inner body to reveal the
Add-link button and other below-fold controls, (c) let Vaul
reposition the focused input correctly when the keyboard opens,
AND (d) snap back to full height when the keyboard hides without
getting stuck at an intermediate height.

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
