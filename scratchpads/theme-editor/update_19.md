# update_19 — fonts on first load + preset-import banner cleanup

## Goal

Two related fixes plus a UX cleanup, all in one slice:

1. **Bug fix**: when navigating to `/dashboard/theme`, the saved
   typography did not apply to either preview surface (Live site
   OR Components panel) until the artist switched to the
   "Typography" tab. After the switch it stayed applied. Root
   cause: `useFontsPreviewLink` was called inside
   `<FontPickerCard>`, which only mounts when the Typography tab
   is active. Without the hook, no `<link rel="stylesheet">` for
   the saved Google Fonts was injected into `document.head`, so
   font stacks fell back to system defaults inside
   `[data-theme-preview]`.
2. **Bug fix (related)**: `extractFontFamilies` only walked
   `font-sans` and `font-display` — update_17 added
   `font-serif` + `font-mono` controls without extending this
   constant. So custom Google serif/mono families were silently
   broken on BOTH the dashboard preview and the live tenant site.
3. **UX cleanup**: the preset import card was a Card-shaped
   banner sitting under the mode toggle, with a 2-line
   description containing two external links (`shadcn/create` +
   `tweakcn`). The shadcn/create link was misleading — `/create`
   emits a hash for the shadcn CLI, not a JSON/CSS payload this
   importer can consume. Reduced to a single inline button beside
   the mode toggle; copy moved into the dialog with the
   shadcn/create reference removed.

Ships in the same PR as update_20 (keyboard font preview), per
user direction.

## What changed

- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/theme-editor.tsx`:
  - Imported `extractFontFamilies` + `googleFontsHref` from
    `@modules-fm/tenant/fonts`.
  - Added `useMemo` to the React import set (used by the moved hook).
  - Mount the hook unconditionally inside `<ThemeEditor>` after
    `theme` is derived — runs on first paint regardless of which
    controls tab is active.
  - Defined `useFontsPreviewLink` at the bottom of the file
    (moved verbatim from `font-picker-card.tsx` with one
    enhancement: dep array now includes `font-serif` + `font-mono`
    primary-family slots so a future serif/mono edit re-runs the
    memo).
- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/font-picker-card.tsx`:
  - Removed the `useFontsPreviewLink` call inside
    `<FontPickerCard>`.
  - Removed the hook function definition.
  - Removed `useEffect` and `googleFontsHref` from imports — both
    no longer used here.
  - Updated the docblock to reflect: lazy preview-rendering
    depends on the saved theme's primary families being loaded
    by the hook now mounted on `<ThemeEditor>`. Also widened the
    "two rows" wording to "four rows" — the picker has carried
    Sans/Display/Serif/Mono since update_17 but the docblock
    still said two.
- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/inline-site-preview-panel.tsx`:
  - Comment-only update: the "Fonts work because
    `useFontsPreviewLink` (mounted by `<FontPickerCard>`)" note
    now correctly attributes the mount to `<ThemeEditor>`.
- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/preset-import-card.tsx`:
  - Stripped the `<section>` wrapper and the description block
    (description + 2 links). Component now returns just the
    `<DialogTrigger>` button + `<DialogContent>` inside `<Dialog>`.
  - Button copy: `Paste preset` → `Import preset`.
  - Description moved into the dialog's `<DialogDescription>`,
    keeping the tweakcn link, dropping shadcn/create entirely.
  - Updated the file's docblock to explain why shadcn/create
    isn't supported (it emits a CLI-only hash).
- `packages/tenant/src/fonts.ts`:
  - `FONT_VAR_NAMES` extended from `['font-sans', 'font-display']`
    to all four font var names. `extractFontFamilies` now walks
    serif + mono too, so the tenant layout's Google Fonts `<link>`
    AND the dashboard preview's hook both load custom serif/mono
    families.
- `packages/tenant/src/fonts.test.ts`:
  - One new vitest case: "also pulls font-serif and font-mono
    from both schemes". 213 passing total (was 212).

## Decisions made

- **Lift the hook to `<ThemeEditor>` rather than create a
  permanent `<link>` in the layout.** The hook re-runs on theme
  edits (preset paste, font picker), so it has to live in a
  client component anyway. Moving it up the tree is the smallest
  change that fixes the "never mounted" failure.
- **Extend `FONT_VAR_NAMES` in this same slice.** The user's bug
  report mentions all four fonts. Without extending, the lift
  alone only fixes sans + display. One trivial constant change +
  one test = complete fix. Confirmed with the user before
  changing the tenant package.
- **Drop shadcn/create from the preset importer.** The `/create`
  link copies a hash like `https://ui.shadcn.com/r/styles/...`
  that only the shadcn CLI parses, not paste-able JSON or CSS.
  Linking it was misleading.
- **One commit for all three changes.** They share the editor
  surface and ship together; splitting hairs across commits
  would not earn its keep on a 5-file diff.

## Observable behavior change

- **Live tenant site**: tenants whose saved theme contains a
  custom Google serif or mono family (via paste import) will now
  load that family server-side. Previously their CSS var pointed
  at `"Family Name", ui-serif, …` but no `<link>` existed for
  the family, so it fell back to the generic. After this PR,
  the family loads. Intended.

## Open questions / blockers

None.

## State

complete — committed as `theme-editor: update_19 — fonts on first load + preset import banner cleanup`.

## For the next session

update_20 ships in the same PR. See `update_20.md` for the
keyboard-preview slice. Both commits land on
`theme-editor/update-19-fonts-fix-and-keyboard-preview` and a
single PR opens against `theme-editor/update-18-shadow-scale-into-components-preview`
(or `main` if the stack has merged by then).
