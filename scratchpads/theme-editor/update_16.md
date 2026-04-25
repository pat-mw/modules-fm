# update_16 — shadow controls + Tailwind v4 shadow scale wiring

## Goal

Surface the 6 shadow components (`--shadow-x`, `--shadow-y`,
`--shadow-blur`, `--shadow-spread`, `--shadow-opacity`,
`--shadow-color`) as sliders + a colour picker in the Other tab,
and wire the 8-step Tailwind v4 shadow scale (`--shadow-2xs` …
`--shadow-2xl`) so shadcn primitives consuming `shadow-md` etc.
respect the artist's edits.

## Branch

Stacked off `theme-editor/update-15-theme-on-page-surfaces`
(PR #48). Base for the stacked PR is that branch.

## What changed

### A) Shadow components promoted to first-class

[packages/tenant/src/theme.ts](../../packages/tenant/src/theme.ts):
- `SHADCN_VAR_NAMES` now includes the 6 components.
- `MODE_SHARED_VARS` includes them too — the slider writes both
  `vars.light` and `vars.dark` in one call (shadows don't
  typically differ between modes; saves the editor a duplicate
  mode round-trip).
- `SHADCN_LIGHT_DEFAULTS` and `SHADCN_DARK_DEFAULTS` get matching
  entries: `x: 0px, y: 1px, blur: 3px, spread: 0px, opacity:
  0.1, color: oklch(0 0 0)`.
- `setVar` / `resetVar` widened from `ShadcnVarName` to
  `AcceptedVarName` so the shadow card can clear the 8
  paste-imported scale entries when an artist tweaks a
  component (see "Auto-clear" below).

The 8 scale entries (`shadow-2xs` … `shadow-2xl`) stay in
`ACCEPTED_EXTRA_VAR_NAMES`. Tweakcn pastes that ship explicit
scale values continue to round-trip; the editor just doesn't
expose direct controls for them.

### B) Calc templates in `@theme` (not `@theme inline`)

[packages/ui/src/styles/globals.css](../../packages/ui/src/styles/globals.css):
- `:root` and `.dark` declare the 6 components (light/dark are
  the same — shadows shared).
- A new `@theme` block (no `inline`) declares the 8 scale
  entries as `var() + calc() + color-mix()` templates over the
  components. Tailwind generates BOTH the CSS variable
  declarations AND the `.shadow-*` utility classes.

The crucial bit: the templates use `var(--shadow-y)` etc. so
the CSS engine resolves them LAZILY at the use site. Inside
`[data-theme-preview]` (or any other scope that overrides
components), the resolved `--shadow-md` picks up the scoped
component values automatically. Single source of truth lives
in the CSS cascade — the editor never has to write 14 vars per
slider tick.

A first-pass attempt with `@theme inline { --shadow-md:
var(--shadow-md); }` self-references didn't work — Tailwind
v4's compiler uses the default theme value rather than the
`:root` cascade override. Switching to a `@theme` block with
the actual calc expressions fixed it.

### C) `<ShadowControlsCard>`

New
[shadow-controls-card.tsx](../../apps/web/app/(platform)/dashboard/(shell)/theme/_components/shadow-controls-card.tsx):
- 5 sliders: X / Y / Blur / Spread / Opacity (with sensible
  ranges and a px-formatted live label).
- 1 `<ColorSwatchPicker>` for `--shadow-color` (reusing the
  picker added in update_13).
- A live preview strip with 7 cards, each carrying a different
  `box-shadow: var(--shadow-{step})` so the artist sees the
  full ramp update as they slide.
- Auto-clear on every component edit: `writeComponent()` calls
  `setVar(name, value)` then `resetVar()`s all 8 scale names so
  any paste-imported explicit `--shadow-md` etc. is cleared and
  the calc templates take over. Without this, tenants who
  pasted a tweakcn theme would see slider edits silently masked
  by the explicit scale strings.

### D) Mounted in the Other tab

[other-controls-panel.tsx](../../apps/web/app/(platform)/dashboard/(shell)/theme/_components/other-controls-panel.tsx) —
Radius slider stays at the top, ShadowControlsCard added below.
`setVar` / `resetVar` props widened to `AcceptedVarName` so the
type flows through.

### E) Test updates

[theme.test.ts](../../packages/tenant/src/theme.test.ts) — the
"storage-only extras" drift test no longer expects the shadow
components in the storage-only list (they're now in
SHADCN_VAR_NAMES + globals.css). The 8 scale entries also drop
from storage-only because they're declared in the `@theme`
block.

## Decisions made

1. **Calc templates in `@theme` (not `@theme inline`).** The
   `inline` form expects the CSS variable to be set elsewhere;
   self-referencing `--shadow-md: var(--shadow-md)` doesn't
   produce a working override. The non-inline form lets
   Tailwind emit both the variable declaration AND the
   utility, with var() resolution happening lazily at use site.
2. **Shadow components are mode-shared.** Same value in
   `vars.light` and `vars.dark`. Most artists tune a single
   shadow style; if a slice later wants per-mode shadows, this
   is a one-line change to `MODE_SHARED_VARS`.
3. **8 scale entries stay in `ACCEPTED_EXTRA_VAR_NAMES`, not
   promoted to `SHADCN_VAR_NAMES`.** They're calc-derived in
   the `@theme` block; the editor never writes them. Keeping
   them ACCEPTED-extra preserves tweakcn paste round-trip with
   no UI surface to maintain.
4. **Auto-clear on component edit.** When the artist touches
   any slider, all 8 scale entries are reset in the draft. Any
   paste-imported overrides at `[data-theme-preview]` get
   removed, so calc templates take over and the slider drives
   the visible scale. Surprising for a hypothetical user who
   pastes a careful scale and expects to also tune one
   component independently — but matches the "components are
   the editor's mental model" framing in the brief.
5. **Linear scale multipliers** chosen by inspection to match
   Tailwind v4 defaults at base (x=0, y=1, blur=3): 2xs (y×1,
   blur×0), xs (y×1, blur×0.67), sm (y×1, blur×1), md (y×4,
   blur×2), lg (y×10, blur×5), xl (y×20, blur×8.33), 2xl
   (y×25, blur×16.67, opacity×2.5). Tunable later.
6. **Live preview strip uses real `box-shadow: var(--shadow-*)`.**
   The strip lives inside the editor (NOT `[data-theme-preview]`),
   so it reflects `:root` defaults, not scoped overrides. That's
   intentional — the strip's job is to show the artist the
   scale they're configuring, with no scope wrapper to confuse
   the cascade.

## Verification

- `pnpm typecheck` → 11/11 green
- `pnpm --filter @modules-fm/tenant test` → 200/200 pass
  (drift assertions updated to reflect new SHADCN names + the
  `@theme` block reading)
- Browser via `pnpm dev`, prod-pointing `.env.local`:
  - `/dashboard/theme` → Other tab → Shadow card visible with 5
    sliders + Color picker + scale preview strip
  - Right-pane Components preview shows shadcn cards with
    live shadows
  - Drag Y offset to 24px → "Upcoming show" card's resolved
    `box-shadow` shows `0px 24px 8px -1px ...` (calc template
    lazily picks up scoped Y)
  - Pick red color preset → shadow color tints to red
    (`color(srgb 0.937 0.267 0.267 / 0.1)`)
  - Live preview strip below the controls re-renders all 7
    boxes as components change
  - Auto-clear verified: emitted CSS for `[data-theme-preview]`
    has only the 6 components, no scale entries (paste-imported
    `--shadow-md` etc. cleared on first slider tick)
- 0 console errors, 0 warnings

## Edge cases handled

- **Paste-imported tweakcn theme.** Scale entries cleared on
  first slider tick; calc templates take over. Caveat: pasting
  again would re-import them; first slider edit clears again.
- **`getComputedStyle` returning unsubstituted custom property
  values.** The wrapper's `getPropertyValue('--shadow-md')`
  still shows `:root`-cascade values even though the wrapper
  has component overrides. This is a getComputedStyle quirk;
  the actual `box-shadow` on descendant elements DOES use the
  wrapper's components correctly (verified end-to-end).
- **Reset all** clears the 6 components AND the 8 scale entries
  in one shot.

## Open questions / parked follow-ups

- **Per-mode shadows.** Drop `shadow-*` from `MODE_SHARED_VARS`
  if dark-mode sites want a different opacity / colour. v1
  keeps them shared.
- **OKLCH-format pastes.** `--shadow-color` pasted as
  `oklch(0 0 0 / 0.5)` (with alpha) would compound with the
  opacity multiplier inside `color-mix(...)`. Documented; user
  should pick opaque colours.
- **Scale multiplier tuning.** Current values mirror Tailwind
  defaults; if artists want a different curve (e.g. flatter
  for minimalist themes), expose a per-step tweak later.
- **`.skip` on tracking / spacing.** `update_17` adds those.

## State

complete — pushed (PR pending). Sliders + color picker drive
the visible shadow scale end-to-end on shadcn primitives in
the Components preview.
