# update_13 — editor layout: controls split into tabs, preview pinned

## Goal

Reshape the editor surface so:

1. **Left column** holds everything chrome-like (title +
   description, Mode switcher, Preset import button) and the
   tabbed controls (Colors / Typography / Other).
2. **Right column** is the preview, full-height, no chrome above
   it.
3. **Colour controls** move from a flat list into category
   accordions with a swatch-trigger popover picker, replacing the
   monolithic `ThemeControlsPanel` with three focused panels.

The previous layout had `ModeSwitcher` and `PresetImportCard`
above the grid, and the page-level `<header>` (title + helper)
above the editor. That stack pushed the preview down so the
artist had to scroll inside `<main>` to see the bottom of the
preview.

## What changed

### Editor restructure

- [apps/web/app/(platform)/dashboard/(shell)/theme/page.tsx](../../apps/web/app/(platform)/dashboard/(shell)/theme/page.tsx) —
  drops the page-level `<header>` and the surrounding stack. The
  editor now owns the full pane:
  `mx-auto flex h-full max-w-[110rem] min-h-0 flex-col px-6 py-4`.
- [theme-editor.tsx](../../apps/web/app/(platform)/dashboard/(shell)/theme/_components/theme-editor.tsx) —
  outer container becomes `grid h-full lg:grid-cols-[26rem_1fr]`.
  Left column: title/description, `<ModeSwitcher>` + `<PresetImportCard>`
  on one row, then the tabs panel that fills remaining height
  with internal scroll. Right column: `<PreviewTabs>` + the
  preview panel, both fed by `flex min-h-0 flex-1` so the preview
  takes 100% of the remaining height.

### Controls split (Colors / Typography / Other tabs)

- New [color-categories-panel.tsx](../../apps/web/app/(platform)/dashboard/(shell)/theme/_components/color-categories-panel.tsx) —
  groups colour vars into 11 accordion categories
  (Primary / Secondary / Accent / Base / Card / Popover / Muted /
  Destructive / Border & Input / Data viz / Sidebar). Each row
  pairs the existing per-mode `setVar`/`resetVar` with a
  swatch-trigger popover picker. Category headers show a
  3-swatch stack so the artist can scan palettes without
  expanding each.
- New [color-swatch-picker.tsx](../../apps/web/app/(platform)/dashboard/(shell)/theme/_components/color-swatch-picker.tsx) —
  popover picker. Trigger renders a swatch of the current value
  (or default when empty). Popover offers presets, recent
  colours (localStorage `modules-fm:theme-color-history`, last 8),
  a native `<input type="color">` (sRGB/hex), and a free-form
  text input that accepts `oklch(...)` / `#hex` / `rgb(...)`.
- New [other-controls-panel.tsx](../../apps/web/app/(platform)/dashboard/(shell)/theme/_components/other-controls-panel.tsx) —
  non-colour, non-typography controls. Currently just `--radius`
  on a slider; placeholder for the spacing + shadow scales which
  round-trip via paste today but aren't editor-exposed.
- Deleted `theme-controls-panel.tsx` — superseded by the three
  panels above.

### Inline preview layout

- [inline-site-preview-panel.tsx](../../apps/web/app/(platform)/dashboard/(shell)/theme/_components/inline-site-preview-panel.tsx) —
  switches the wrapper from `space-y-2` + fixed `h-[48rem]`
  scroll surface to `flex h-full flex-col` + `min-h-0 flex-1`
  scroll. Now the preview owns whatever height the right column
  gives it, instead of always being 768px tall.

## Decisions made

1. **Hardcode categories (initial cut).** `CATEGORIES` in
   `color-categories-panel.tsx` is a hand-written list of 11
   buckets with friendly per-var labels ("Background" /
   "Foreground" inside each pair) and ordering. Tradeoff: zero
   maintenance for the curated shadcn surface in exchange for
   not auto-picking up new shadcn vars. Open for discussion —
   see "Open questions" below.
2. **Title/description live inside the editor**, not in
   `page.tsx`. The header is intentionally part of the
   left-column layout so it doesn't steal preview height.
3. **Preview tabs stay in the right column.** The Live /
   Components toggle belongs above the surface it controls,
   not in the chrome row.
4. **Tabs use `variant="line"`** (already present in the UI
   package) for a low-chrome look — colour categories provide
   the visual interest, tab strip stays subdued.

## Resolved during this session

- **"Hex doesn't apply" was a misclick.** User was editing
  `Primary` expecting it to be the page-level Background /
  Foreground (which lived under `Base`). No actual bug in the
  pick → save → render path — every gate accepts hex
  (`VALUE_REGEX` includes `#`, serializer echoes verbatim,
  currently-saved CSS already contains `--shadow-color:#000000`).
  The fix was the category reorder below.

## Followup edit — category reorder

`CATEGORIES` reordered so the bare/untagged surface vars come
first:

1. **Base** (`background`, `foreground`) — default-open
2. **Border & Input** (`border`, `input`, `ring`)
3. Primary
4. Secondary
5. Accent
6. Muted
7. Card
8. Popover
9. Destructive
10. Data viz
11. Sidebar

Default-open changed from `primary` → `base`. The new top-of-list
matches what most artists expect to edit first (page background
+ text colour) instead of the shadcn primary token, which
applies only to elements styled with `bg-primary` /
`text-primary-foreground`.

## Open questions

- **Auto-derive categories vs hardcoded?** Recommendation
  (still standing): hybrid — derive groups from var-name prefix,
  overlay map for friendly labels + ordering + "Base" bucket for
  prefix-less vars. ~40 lines, surfaces new shadcn vars
  automatically instead of dropping them. Hardcoded list is
  shippable now; refactor can land as `update_14` if the user
  wants future-proofing.

## State

in progress — pushed (PR #45). Layout + reorder verified via
typecheck + dev compile. One open item above needs user input
before close-out.

## For the next session

User decided in this session to keep the hardcoded `CATEGORIES`
list — auto-derive isn't worth the complexity for a stable
shadcn surface, and `parseThemePreset` already warns on unknown
keys from tweakcn paste so surprise vars don't go silent.

Three follow-up slices planned (full plan in
[handoff_next_session.md](./handoff_next_session.md)):

- **update_14 — font picker rebuild.** Replace the
  `DropdownMenu` over 36 curated families with a `cmdk`-based
  `Command` combobox sourcing the full Google Fonts catalogue
  (static metadata snapshot at
  `packages/tenant/src/google-fonts.ts`, ~150KB gzipped).
  Searchable; curated 36 stay as a "Featured" group at the top.
  Custom… stays as the explicit free-text row.
- **update_15 — shadow controls.** New `ShadowControlsCard` in
  the **Other** tab — sliders for `shadow-x/y/blur/spread/opacity`
  plus `ColorSwatchPicker` for `shadow-color`. Auto-compute the
  8-step scale (`shadow-2xs` → `shadow-2xl`) from the
  components. Wire `globals.css @theme inline` so shadcn
  primitives consume the overrides.
- **update_16 — spacing + tracking + secondary fonts.**
  `--spacing` slider, tracking (single base or 6-step scale),
  and extend the font picker to Sans / Display / Serif / Mono.

Recommended order: 14 → 15 → 16. 14 is small and self-contained;
15 has the most visible impact; 16 is mechanical once 14 lands.

Branch is `theme-editor/update-13-editor-layout`, base
`theme-editor/update-12-inline-preview` (PR #44). Don't close
out parent PRs — same preservation rule as previous slices.
