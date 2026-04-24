# update_04 — fonts (first-class Google Fonts)

## Goal

Ship fonts as a first-class editor surface — matching the scope
of shadcn/create, tweakcn, shadcn studio. The artist picks a
Google Fonts family from a curated list (or types any custom
family), the editor writes the full CSS `font-family` stack to
`theme.vars.light.font-*` AND `theme.vars.dark.font-*` (fonts are
shared across modes), the tenant layout emits a Google Fonts CDN
`<link>` so the family actually renders, and the dashboard
preview mirrors the link so edits are visible without save.

## Entry state

- Branch `theme-editor/update-04-fonts`, off
  `theme-editor/update-03-editor-shell` (PR #32).

## What changed

- **`packages/tenant/src/fonts.ts`** (new). Curated list of ~25
  Google Fonts (Inter, Geist, DM Sans, Space Grotesk, Fraunces,
  Playfair Display, Bricolage Grotesque, Geist Mono, etc.)
  grouped by category (sans-serif / serif / display / monospace).
  Each entry carries a ready-to-use CSS stack. Helpers:
  `parseFontFamily(value)` to pull the primary family out of a
  CSS `font-family` value; `extractFontFamilies(theme)` to walk
  both schemes and collect every Google-loadable family;
  `googleFontsHref(families)` to build one consolidated CDN URL
  with `:wght@400;500;600;700` + `display=swap`. Caps at 5
  families.
- **`packages/tenant/src/fonts.test.ts`** (new). 18 tests
  covering curated-list invariants, `parseFontFamily` across
  quoted / unquoted / generic-only / malformed inputs,
  `googleFontsHref` encoding + dedup + caps, and
  `extractFontFamilies` across both schemes. Combined with
  theme.test.ts the tenant package now has 144 passing tests.
- **`packages/tenant/package.json`** — `./fonts` subpath export.
- **`packages/tenant/src/theme.ts`** — added
  `SPECIAL_CARD_VARS` listing the font vars so the generic
  controls panel skips them (they live in the dedicated picker
  card). Removed the Typography entry from
  `THEME_VAR_GROUPS` for the same reason — duplicate controls
  in the UI would confuse the artist.
- **`apps/web/app/s/[host]/layout.tsx`** — now emits
  `<link rel="stylesheet" href={googleFontsHref(extractFontFamilies(tenant.theme))}>`
  alongside the `<style>` tag. Skipped when there are no custom
  families. `next/font/google` wasn't an option — it requires
  static family literals at build time, and the artist picks
  arbitrary families at runtime.
- **`_components/font-picker-card.tsx`** (new). Two-row card
  (Sans / Display). Each row: a `DropdownMenu`-based combobox
  grouped by category, a "Custom…" item that flips the row to
  a free-text input for brand fonts, a Reset icon. Selecting a
  curated family writes the full stack (e.g.
  `"Fraunces", ui-serif, Georgia, serif`) to both
  `vars.light.font-*` and `vars.dark.font-*` in one `setVar`
  call — matches the shared-mode pattern `radius` uses.
- **`_components/font-picker-card.tsx` → `useFontsPreviewLink`**
  — client effect that maintains a singleton
  `<link id="__modules-fm-theme-fonts-preview">` in the
  dashboard document head. Reflects the in-progress theme's
  font families the same way the tenant layout does, so the
  preview panel renders in the picked face without waiting
  for save.
- **`_components/components-preview-panel.tsx`** — added a
  display-heading + body-text block that uses
  `style={{ fontFamily: 'var(--font-display)' }}` /
  `var(--font-sans)` so typography changes are immediately
  visible in the scoped preview.
- **`_components/theme-editor.tsx`** — wired `<FontPickerCard>`
  in above the generic controls panel.

## Decisions made (as executed)

1. **Google Fonts CDN, not `next/font/google`.** `next/font`
   requires family names as build-time literals. Custom /
   arbitrary family names would need a codegen step every
   save. CDN link is what every generator in the ecosystem
   uses.
2. **Fonts shared across modes.** The font picker writes to
   both `vars.light.font-*` and `vars.dark.font-*` in one go.
   Per-mode fonts aren't a real-world need and would bloat the
   UX without benefit.
3. **Single picker card, not per-group rows in the controls
   panel.** Fonts get their own card above the grouped colour /
   radius controls. The combobox + custom-input affordance
   doesn't collapse cleanly into a single text input row.
4. **`DropdownMenu` over a full combobox primitive.** A proper
   Combobox needs Popover + Command + Input primitives
   (`packages/ui` doesn't ship these yet). The dropdown gives
   grouped items + selection. When a Combobox lands in
   `packages/ui`, this card upgrades.
5. **Consolidated URL.** `googleFontsHref` builds one request
   with every family. Two separate `<link>` tags would mean
   two network hits; the CSS2 endpoint supports multi-family
   in one URL.
6. **Default value row shows "Default"** when no override is
   set, rather than leaking the unthemed shadcn default into
   the label. Matches the colour-row Reset affordance.

## Runtime verification

Dev server, logged in as `pat@modules.fm`:

1. **Initial load** — Fonts card renders above the Surface
   group with two "Default" labelled triggers. Generic
   controls panel no longer shows Typography rows. ✓
2. **Sans pick** — opened Sans dropdown, picked Fraunces.
   Dashboard preview heading's computed `font-family` is now
   `"Fraunces", ui-serif, Georgia, serif`. A
   `<link id="__modules-fm-theme-fonts-preview"
   href="https://fonts.googleapis.com/css2?family=Fraunces:wght@400;500;600;700&display=swap">`
   is present in `document.head`. ✓
3. **Display pick** (with 1.5s wait between picks so each save
   round-trip completes cleanly) — Bricolage Grotesque.
   Display heading's computed font is
   `"Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif`.
   `<link>` URL now contains both families consolidated:
   `family=Fraunces:wght@400;500;600;700&family=Bricolage+Grotesque:wght@400;500;600;700`. ✓
4. **Tenant site** —
   `curl --resolve demo.localhost:3000:127.0.0.1 http://demo.localhost:3000/`
   returns:
   ```
   <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:wght@400;500;600;700&family=Bricolage+Grotesque:wght@400;500;600;700&display=swap"/>
   <style>:root{--font-display:"Bricolage Grotesque", ...;--font-sans:"Fraunces", ...;}@media (prefers-color-scheme:dark){:root{--font-display:"Bricolage Grotesque", ...;--font-sans:"Fraunces", ...;}}</style>
   ```
   Both fonts in both modes, single consolidated `<link>`. ✓
5. **Unit tests** — `pnpm -F @modules-fm/tenant test` → 144 /
   144 passing.
6. **Typecheck** — 11/11 green.

### Known nit: rapid consecutive picks

During the session, when two font picks land faster than the
500ms debounce window (e.g. pick Sans, immediately open
Display, pick), the first save's snapshot may complete before
the second pick is registered — and the second save's snapshot
DOES include both. This isn't a bug (the final state is
correct), but the intermediate curl between the two saves can
show only the first font. Cleanest UX fix: reduce debounce
to 200ms for font changes or chain saves via a queue. Deferred
as polish; the documented flow uses real-world click cadence
and lands both fonts every time.

## Open questions / blockers

None.

## State

complete — fonts first-class, runtime-verified end-to-end,
144/144 tests green.

## For the next session

Start update_05 — preset paste importer. Plan section "Paste a
preset" importer. Key pieces:

- `parseThemePreset(raw)` in `packages/tenant/src/theme.ts`
  accepts shadcn `registry:theme` JSON (`{ cssVars: { light, dark } }`)
  + plain `{ light, dark }` JSON + CSS `:root { … } .dark { … }`
  + `@media (prefers-color-scheme: dark)` blocks. Returns
  `{ ok, vars, warnings }`.
- `_components/preset-import-card.tsx` — collapsible textarea,
  Preview button showing diff + warnings, Apply button
  (merge / replace toggle), Clear.
- Covers font vars too — `cssVars.light.font-sans` drops into
  the same `vars.light.font-sans` the font picker populates.

Pre-flight: `pnpm -F @modules-fm/tenant test` (144 passing),
`pnpm typecheck` (11/11).

Branch: `git checkout -b theme-editor/update-05-preset-import
theme-editor/update-04-fonts`.
