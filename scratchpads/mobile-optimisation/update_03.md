# update_03 — Theme editor mobile preview UX (slide-over)

## Goal

On mobile (<`lg`, i.e. <1024px), the theme editor's dual-column
layout doesn't fold cleanly: stacking controls on top of the
preview means the controls and preview both compete for the
viewport and neither is comfortable to use. Replace that with a
single-pane slide-over pattern:

- Default state: only the **theme controls** panel is visible,
  filling the viewport. A "Preview" CTA at the top opens the
  preview.
- Open state: the controls slide off-screen left, the **preview**
  slides in from the right and replaces them. A "Back" button at
  the top of the preview returns to controls.
- Desktop (`lg:`+): unchanged dual-column grid (current behaviour).

This is slice 03 of the `mobile-optimisation` workstream, stacked
off slice 02's branch. Slice 02 (PR #56) keeps the shell + scroll
fix narrowly reviewable; this slice adds one mobile UX pattern on
top.

## Entry state

- Branch: `mobile-optimisation/update-03-theme-mobile-preview`,
  cut from `mobile-optimisation/update-02-shadcn-sidebar` at HEAD
  `55f856a` (slice 02 + scroll fix).
- `pnpm typecheck` 11/11 green at entry.
- Theme editor lives at
  `apps/web/app/(platform)/dashboard/(shell)/theme/_components/theme-editor.tsx`
  with `<ModeSwitcher>`, `<PresetImportCard>`, `<Tabs>` in the
  left column and `<PreviewTabs>` + either
  `<InlineSitePreviewPanel>` or `<ComponentsPreviewPanel>` in the
  right column. Both panels currently visible at all viewports.

## Plan

Single-file change on `theme-editor.tsx`:

1. **Add mobile state.** New `useState<boolean>` —
   `mobilePreviewOpen` — defaults to `false`. Toggled by:
   - "Preview" button in the controls header (mobile-only)
   - "Back to theme" button in the preview header (mobile-only)
2. **Layout switch via Tailwind.**
   - At `lg:`+ keep the existing
     `grid grid-rows-[minmax(0,1fr)] grid-cols-[26rem_1fr]` layout —
     both columns visible.
   - Below `lg:`, switch to a `relative overflow-hidden` container
     with both panels positioned `absolute inset-0` and toggled
     by `translate-x` based on `mobilePreviewOpen`. Slide animation
     via `transition-transform duration-300 ease-out`.
3. **Mobile chrome.**
   - Controls panel: append a "Preview" button to the existing
     mode-switcher / preset-import row (rendered `lg:hidden`).
     `<Eye>` icon + "Preview" label, `onClick={() =>
     setMobilePreviewOpen(true)}`.
   - Preview panel: prepend a back row `lg:hidden` containing a
     "← Back to theme" button at the top, before `<PreviewTabs>`.
4. **Accessibility.** When a mobile panel is off-screen, mark
   `aria-hidden="true"` on it and use `pointer-events-none` so the
   buttons inside don't capture focus or pointer events. The
   `inert` attribute would be cleaner but isn't on every browser
   yet — `pointer-events-none` + `aria-hidden` is the safer
   shadcn-aligned fallback (mirrors what the page builder's
   `Inspector` does when collapsed).
5. **Preserve dirty banner.** `<DirtyBanner>` is sibling to the
   grid; stays at the bottom on both layouts. No change.

## Decisions to make

- **Animation duration.** 300ms `ease-out` is the shadcn / radix
  default for sheet/dialog transitions. Land at that.
- **Back button label.** "Back to theme" reads naturally;
  alternative is just "← Theme" which is shorter but more
  cryptic. Choose the longer label.
- **Preview button position.** Right-side of the mode-switcher /
  preset-import row, alongside Import preset. Justifies the row
  visually and groups all "open another surface" actions
  together.

## What to verify

- Mobile (375×812):
  - Default: only theme controls visible. Preview button shown.
  - Tap Preview → slides in from the right, controls slide off
    left. Back button visible.
  - Tap Back → reverse animation, controls return.
  - All theme edits still apply (changing a colour while preview
    is open updates the preview live).
- Desktop (1440×900):
  - Identical to slice 02: dual-column grid, both panels visible.
  - Preview / Back buttons hidden (`lg:hidden`).
  - Inner scroll independence preserved.
- `pnpm typecheck` 11/11 green.
- No new console errors.

## What changed (as built)

- **`apps/web/app/(platform)/dashboard/(shell)/theme/_components/theme-editor.tsx`**
  - New `useState<boolean>` — `mobilePreviewOpen` — defaulting to
    `false`.
  - Outer wrapper: `relative h-full min-h-0 overflow-hidden lg:grid
    lg:grid-rows-[minmax(0,1fr)] lg:gap-6 lg:overflow-visible
    lg:[grid-template-columns:minmax(0,26rem)_minmax(0,1fr)]`. On
    `<lg:` it's a relative-positioned overflow-hidden container;
    on `lg:`+ it switches to the dual-column grid.
  - Both columns now `absolute inset-0 ... transition-transform
    duration-300 ease-out` with `lg:relative lg:inset-auto
    lg:translate-x-0 lg:transition-none` to unwind on desktop.
  - Controls column: `translate-x-0` when closed, `-translate-x-full`
    when open. `aria-hidden="true"` and
    `pointer-events-none lg:pointer-events-auto` when off-screen.
  - Preview column: `translate-x-full` when closed, `translate-x-0`
    when open. Same aria/pointer handling.
  - Mobile-only **Preview** button (`<Eye>` icon) added next to
    Import preset in the controls header. `lg:hidden`.
  - Mobile-only **← Back to theme** button (`<ArrowLeft>`)
    prepended to the preview column. `lg:hidden`.

- **`scratchpads/mobile-optimisation/update_03.md`** — this file.

No changes to `<DirtyBanner>`, `<ComponentsPreviewPanel>`,
`<InlineSitePreviewPanel>`, or any other surface — purely a
container-shape change in `theme-editor.tsx`.

## Decisions made

- **Animation: 300ms `ease-out`.** Matches shadcn's sheet/dialog
  defaults; feels native without being distracting.
- **Preview button next to Import preset.** Groups "open another
  surface" actions together; alternative was below the mode
  switcher in its own row, but that wasted vertical space on
  mobile.
- **`pointer-events-none` + `aria-hidden`, not `inert`.** `inert`
  has uneven Safari support; the combo achieves the same
  practical effect (off-screen content doesn't grab focus, isn't
  in tab order, doesn't surface to AT) and works everywhere.
- **`absolute inset-0` + `lg:relative lg:inset-auto`, not display
  toggling.** Keeping both panels in the DOM at all times means
  state (mode, theme draft, draft form values) survives the
  toggle without re-mount. CSS-only transition also gets us the
  slide animation for free.
- **`lg:[grid-template-columns:...]` arbitrary value, not
  `lg:grid-cols-[...]`.** Tailwind's `grid-cols-[...]` binds to
  `repeat(...)` shorthand under the hood, which doesn't accept
  the bare two-track form we want. Using the arbitrary
  `[grid-template-columns:...]` syntax sidesteps that. (The
  pre-existing version used `lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]`
  which also worked — kept that style intact in the previous
  layout, switched to the explicit form here only because the
  surrounding utilities now drive the layout switch and being
  literal about which property is involved makes the diff
  easier to read.)

## Runtime verification

- **Mobile 375×812**:
  - Default load → controls visible, Preview button shown,
    preview off-screen right (verified via DOM check). Dirty
    banner visible at bottom.
  - Tap Preview → slide animation, preview now visible with
    `← Back to theme` button at top, Live site / Components
    tab bar, page selector, iframe preview rendering. Controls
    off-screen left.
  - Tap Back → reverse animation, controls return.
- **Desktop 1024px** (`lg:` breakpoint exactly):
  - `display: grid`, `grid-template-columns: 416px 280px`.
  - Preview button hidden (`getComputedStyle.display === 'none'`).
- **Desktop 1023px** (one px below `lg:`):
  - Single-column layout, Preview button visible.
- **Desktop 1280×800**:
  - Dual-column grid renders normally, both panels visible
    side-by-side. Live site preview iframe shows the demo
    artist's home page. Components tab also works (verified in
    slice 02's scroll test).
  - No regression vs. slice 02 behaviour.
- `pnpm typecheck` 11/11 green.
- No new console errors.

## Open questions / blockers

- **Tablet (768–1023px)**: the slide-over takes the full inset
  width on tablet too, which is fine for now. If a tablet user
  wants both panels visible, they can rotate or zoom out — same
  as the prior behaviour. Worth flagging in the audit slice
  (update_04) whether to add a `md:` breakpoint that keeps the
  dual-column at tablet sizes.

## State

complete — slice landed, mobile slide-over verified at the
`lg:` boundary on both sides, desktop unchanged from slice 02.

## For the next session

Slice 04 is the audit pass per the original update_01 plan,
walking every page on mobile + desktop and capturing findings
into a single critique-only update. It's bumped from update_03
to update_04 because this slice took the slot.

Pre-flight: `supabase status`, `pnpm install --frozen-lockfile`,
`pnpm typecheck` (expect 11/11), `pnpm dev`. Symlink
`.env.local` from the repo root if the worktree is fresh.

Branch lineage: `mobile-optimisation/update-02-shadcn-sidebar`
(PR #56) → `mobile-optimisation/update-03-theme-mobile-preview`
(this slice). Next branch:
`mobile-optimisation/update-04-mobile-audit` cut from this one.

