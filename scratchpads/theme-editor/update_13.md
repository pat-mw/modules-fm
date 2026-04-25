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

## Open questions / blockers

1. **Hex doesn't apply through the new picker (user-reported).**
   I traced the value path end-to-end (`commit` → `onChange` →
   `setVar` → `mutateDraft` → `serializeThemeToCss`) and
   `VALUE_REGEX` accepts `#`, the serializer echoes hex
   verbatim, and the currently-saved CSS already contains
   `--shadow-color:#000000` so the round-trip works for at
   least one hex value. **Need user to confirm**: does the
   dirty banner appear after picking? Does the trigger swatch
   update? Is it specific to certain vars (`--background`,
   `--primary`) where the wrapper chrome doesn't visibly
   change vs vars used by the rendered blocks? Holding fix
   until repro narrows.
2. **Auto-derive categories vs hardcoded?** User asked whether
   `CATEGORIES` should derive from the var-name prefix
   (`--muted-foreground` → "Muted") so new shadcn vars surface
   automatically. My recommendation: hybrid — derive groups
   from prefix, overlay map for friendly labels + ordering +
   "Base" bucket for prefix-less vars (`background`,
   `foreground`, `border`, `input`, `ring`, `radius`).
   ~40 lines, surfaces unknown vars in a fallback bucket
   instead of dropping them. Awaiting user answer.

## State

in progress — pushed for review. Layout fix is verified via
typecheck + dev compile. Two open items above need user input
before close-out.

## For the next session

- If user wants the categories refactor: do it inside this PR
  (small surface) before merge, OR stack it as `update_14` if
  the repro work for the hex bug pulls in more code.
- The hex repro details should land here as comments in this
  update once the user confirms — fix follows.
- Branch is `theme-editor/update-13-editor-layout`, base
  `theme-editor/update-12-inline-preview` (PR #44). Don't close
  out parent PRs — same preservation rule as previous slices.
