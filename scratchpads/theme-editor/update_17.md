# update_17 — spacing + tracking + secondary fonts

## Goal

Round out the editor's coverage of the latest shadcn surface:

1. **Secondary fonts.** `--font-serif` and `--font-mono` were
   already paste-imported (in `ACCEPTED_EXTRA_VAR_NAMES`) but
   the editor only exposed `--font-sans` and `--font-display`.
   Promote them and surface in the existing FontPickerCard as
   two new rows.
2. **Spacing.** Single `--spacing` slider (Tailwind v4 base
   unit; default `0.25rem`) in the Other tab. Drives every
   `p-*` / `m-*` / `gap-*` utility.
3. **Letter spacing.** Single `--tracking-normal` slider
   (default `0em`) — covers body text. The 5 outer levels
   (`tighter`, `tight`, `wide`, `wider`, `widest`) stay
   paste-importable but unsurfaced.

## Branch

Stacked off `theme-editor/update-16-shadow-controls` (PR #49).

## What changed

### A) `theme.ts` — promote vars

[packages/tenant/src/theme.ts](../../packages/tenant/src/theme.ts):
- `SHADCN_VAR_NAMES` adds `font-serif`, `font-mono`,
  `spacing`, `tracking-normal`.
- `MODE_SHARED_VARS` adds the same four — fonts + base
  spacing + tracking shared between light/dark.
- `SPECIAL_CARD_VARS` adds `font-serif` and `font-mono` so the
  generic colour grid doesn't try to surface them (the
  FontPickerCard does).
- `SHADCN_LIGHT_DEFAULTS` / `SHADCN_DARK_DEFAULTS` get matching
  entries: serif=Lora, mono=JetBrains Mono, spacing=0.25rem,
  tracking-normal=0em.
- `ACCEPTED_EXTRA_VAR_NAMES` shrinks: removes the four
  newly-promoted names. `tracking-tighter` / `-tight` / `-wide`
  / `-wider` / `-widest` stay storage-only.

### B) CSS sources

[tooling/tailwind-config/preset.css](../../tooling/tailwind-config/preset.css)
gets the canonical declarations for the four new theme keys
(it's the shared brand preset, the right home for cross-app
typography + spacing tokens):

```css
@theme {
  --font-serif: "Lora", ui-serif, Georgia, serif;
  --font-mono: "JetBrains Mono", ui-monospace, …;
  --spacing: 0.25rem;
  --tracking-normal: 0em;
}
```

Tailwind v4 emits both the CSS var declaration AND the
matching utility. `--spacing: 0.5rem` doubles every `p-*`,
`m-*`, `gap-*` utility immediately via `calc(var(--spacing) *
N)`. Confirmed in browser: setting `--spacing: 0.5rem` on
`[data-theme-preview]` makes a `p-6` card go from `26.4px`
padding to `48px`.

[packages/ui/src/styles/globals.css](../../packages/ui/src/styles/globals.css)
keeps the shadow-scale `@theme` block from update_16 unchanged.

### C) `<FontPickerCard>` — four rows

[font-picker-card.tsx](../../apps/web/app/(platform)/dashboard/(shell)/theme/_components/font-picker-card.tsx) —
`FontVar` widens to include `font-serif | font-mono`. `ROWS`
gains two entries with helper copy explaining when each is
used. The cmdk combobox is unchanged — same Featured + 5
category groups + Custom… escape, just rendered four times.

### D) `<OtherControlsPanel>` — Spacing + Letter spacing sliders

[other-controls-panel.tsx](../../apps/web/app/(platform)/dashboard/(shell)/theme/_components/other-controls-panel.tsx):
- Spacing slider: 0.125–0.5rem range, step 0.025, default 0.25.
- Letter spacing slider: -0.05–0.1em range, step 0.005,
  default 0. Signed display ("+0.025em").
- Both use the existing `setVar`/`resetVar` mode-shared write
  path. Both have a Reset icon.

### E) Test updates

[theme.test.ts](../../packages/tenant/src/theme.test.ts) —
storage-only drift list shrinks to the 5 unsurfaced tracking
levels. New SHADCN_VAR_NAMES → globals/preset drift checks
generated automatically by the existing test loop.

## Decisions made

1. **Single tracking slider, not 6.** Per the slice plan:
   "single base is simpler". `tracking-normal` covers body
   text; the 5 outer levels stay paste-importable. If users
   demand per-level control later, add controls in a follow-up.
2. **Spacing range 0.125–0.5rem, step 0.025.** Captures the
   useful design space (half-default to double-default) with
   enough resolution for typography-scale tweaks.
3. **Letter-spacing range -0.05 to +0.1em.** Mirrors the
   bounds of Tailwind's defaults (tighter…widest) so the
   slider can effectively produce any value the static scale
   ships.
4. **`tracking-normal` only affects elements that use the
   `tracking-normal` Tailwind class.** Expected — Tailwind
   doesn't apply `letter-spacing: normal` to every element,
   only those that opt in. Documented in the helper text:
   "Body letter-spacing via `--tracking-normal`. Tighter /
   wider variants stay at Tailwind defaults."
5. **Default fonts.** Lora (serif) and JetBrains Mono. Both
   are in the curated `CURATED_GOOGLE_FONTS` from update_14,
   so they render in their own family in the picker without
   any additional CDN load.
6. **Did NOT extract a separate `<TypographyScaleControlsCard>`**
   — the 4 font-picker rows live in the existing card unchanged
   (just two more rows). Spacing + tracking sit alongside
   Radius in the Other tab. Both surfaces stay simple.

## Verification

- `pnpm typecheck` → 11/11 green
- `pnpm --filter @modules-fm/tenant test` → 212/212 pass
  (was 200; +12 from new SHADCN_VAR_NAMES drift assertions)
- Browser via `pnpm dev`:
  - `/dashboard/theme` → Typography tab → Font picker shows
    4 rows: Body=Inter, Display=Outfit, Serif=Merriweather,
    Mono=JetBrains Mono (current saved theme)
  - Other tab → Sliders: Radius, Spacing, Letter spacing,
    Shadow (5 components + color)
  - `[data-theme-preview]` override of `--spacing: 0.5rem`
    doubles a `p-6` card's padding from 26.4px → 48px
  - Slider state, ARIA values, and DOM all wire correctly
- Paste-import compatibility preserved: tracking-tighter et al
  still round-trip via `ACCEPTED_EXTRA_VAR_NAMES`
- 0 console errors, 0 warnings

## Open questions / parked follow-ups

- **Per-level tracking controls.** Surface 6 sliders if the
  single slider proves too coarse. Low priority.
- **Tracking on body by default.** Consider adding
  `letter-spacing: var(--tracking-normal)` to `body` in
  globals.css' `@layer base` so the slider has visible effect
  without explicit utility classes. Out of scope — would
  affect the dashboard chrome too.
- **Spacing slider granularity.** 0.025 step might feel jumpy
  for fine tuning; could go to 0.0125. Wait for feedback.

## State

complete — pushed (PR pending). All four ticket items from
update_13's handoff (font picker rebuild, theme on page
surfaces, shadow controls, spacing + tracking + secondary
fonts) now landed across PRs #47, #48, #49, and this PR.
