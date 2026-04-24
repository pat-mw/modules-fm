# update_05 — preset paste importer

## Goal

Let the artist paste a theme from [shadcn/create](https://ui.shadcn.com/create),
[tweakcn](https://tweakcn.com), shadcn studio, or any of the 10k+
themes at [ui.jln.dev](https://ui.jln.dev), and have every
variable — colours, radius, fonts — populate the editor in one
click. Supports both the canonical shadcn **registry JSON**
(`cssVars.light` / `cssVars.dark`) and raw **CSS** (`:root { … }`
plus optional `.dark { … }` or
`@media (prefers-color-scheme: dark) { :root { … } }`).

## What changed

- **`packages/tenant/src/theme.ts`** — added `parseThemePreset`
  + supporting helpers. Pure function, no network / DOM.
  Parses JSON first (registry shape with `cssVars`, or the bare
  `{ light, dark }` shape some tools emit), else falls through
  to CSS extraction (`:root`, `.dark`, or
  `@media (prefers-color-scheme: dark) { :root { … } }`).
  Normalises keys (strips leading `--`, lowercases), drops
  unknown var names with a per-var warning, validates every
  value through the same `isValidThemeValue` regex Zod uses,
  and caps total output at `SHADCN_VAR_NAMES.length * 2` keys.
  Returns `{ ok: true, vars: { light?, dark? }, warnings: [] }`
  or `{ ok: false, error }`.
- **`packages/tenant/src/theme.test.ts`** — added 17 tests:
  registry-shape happy path, bare `{ light, dark }` shape,
  light-only JSON, unknown-name warnings, `--` prefix stripping,
  hostile-value filtering, CSS `:root` alone, `:root + .dark`,
  `:root + @media`, font-family preservation, and five garbage
  input cases. Tenant package now 160 / 160 green.
- **`_components/preset-import-card.tsx`** (new). Collapsible
  section at the top of the editor:
  - **Collapsed state** — short intro copy, links to
    `shadcn/create` and `tweakcn`, "Paste preset" button.
  - **Expanded state** — `<Textarea>` for the paste, live
    `<PreviewPanel>` diffing the parsed vars against the
    current light/dark maps (counts added / changed /
    unchanged, shows the first 8 with old→new colouring),
    a yellow warnings list for skipped keys, a "Replace
    existing overrides" checkbox (default off — merge is
    less destructive), Clear / Apply / Close buttons.
  - **Apply** calls back into the editor's `applyPreset` which
    reuses the existing debounced-save path — no new server
    round-trip logic.
- **`_components/theme-editor.tsx`** — added `applyPreset`
  callback and mounted `<PresetImportCard>` above the controls
  grid. Merge semantics default; replace drops existing
  overrides not mentioned in the paste.

## Decisions made (as executed)

1. **Parse client-side only.** No server-side parse endpoint.
   The validated `{ vars }` goes through the existing
   `tenants.updateTheme` Zod gate on save, so server
   validation happens once regardless of how the map got
   there (manual edit, preset paste, etc.).
2. **Merge is the default, replace is opt-in.** Artists
   commonly paste a partial preset as a "starter" — destroying
   their manual tweaks would frustrate. The checkbox is visible
   in the same area as Apply so it's never hidden.
3. **CSS block extraction via lazy `([\s\S]*?)}` regex.** Grabs
   only up to the FIRST `}` which protects against hostile
   pastes that try to inject `}html{display:none` — the content
   after the block is simply not seen by the decl parser.
4. **Warnings over hard rejects.** An unknown variable name or
   a hostile value doesn't fail the whole paste; the valid
   subset still lands, and the warning tells the artist what
   was skipped. Lower-friction for real pastes that may
   contain generator-specific extras (e.g. chart colours the
   editor doesn't expose yet).
5. **Key cap at `SHADCN_VAR_NAMES.length * 2`.** Defensive
   against pathological pastes. Real themes never approach
   this — but a 10MB paste shouldn't DoS the parser.
6. **No "apply to light only / dark only" toggle.** Keeping
   the apply semantics simple: whatever's in the paste lands.
   The artist can toggle modes and edit individual vars after.

## Runtime verification

Dev server, logged in as `pat@modules.fm`:

1. **Registry JSON paste** — pasted a generator-style preset
   with 8 light + 6 dark vars (including `font-sans: Manrope`).
   Diff panel reported "Light: 8 variables · 8 new · Dark: 6
   variables · 6 new", no warnings, no errors. Clicked Apply.
   `curl demo.localhost:3000/` returned:
   - `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@…">` (font loaded)
   - `<style>:root{--background:oklch(0.98 0.02 60);…--radius:0.75rem;}@media (prefers-color-scheme:dark){:root{…}}</style>`

   All 8 light vars in `:root` alphabetical, all 6 dark vars in
   the media block. ✓
2. **CSS block paste with hostile fragments** — pasted:
   ```
   :root {
     --primary: oklch(0.5 0.22 150);
     --not-a-real-var: red;
     --secondary: oklch(0.97 0 0);
     --bad-value: something;}html{display:none;
   }
   .dark { --primary: oklch(0.7 0.22 150); }
   ```
   Diff panel showed "Light: 2 variables · 1 new · 1 changed"
   (primary + secondary; `not-a-real-var` + `bad-value` skipped
   with warnings). Dark: `--primary` changed. The fragment
   after `;}` never reached the decl parser because the lazy
   `}` regex stops at the first brace. ✓
3. **Unit tests** — `pnpm -F @modules-fm/tenant test` → 160
   passing (142 theme + 18 fonts).
4. **Typecheck** — 11/11 green.

## Open questions / blockers

None.

## State

complete — paste importer shipped, runtime-verified with a real
registry JSON preset and a hostile CSS block, 160/160 tests
green.

## For the next session

Start update_06 — embedded live-site preview (iframe +
postMessage bridge). Plan section "embedded live-site preview"
owns the detail. Key pieces:

- New `_components/site-preview-panel.tsx` — iframe src pointing
  at `http://<tenantHost>/?theme-preview=1`, page switcher fed
  by `pages.list`, Light / Dark preview toggle, parent-side
  `postMessage` publisher.
- New `apps/web/app/s/[host]/_components/theme-preview-bridge.tsx`
  — `'use client'` listener that gates on `?theme-preview=1`,
  enforces origin allowlist, applies overrides via a singleton
  `<style>`.
- Tenant layout mounts the bridge.
- Replace the default tab of the right panel with the iframe;
  keep `ComponentsPreviewPanel` as a secondary "Components" tab.

Pre-flight: `pnpm -F @modules-fm/tenant test` (160), `pnpm
typecheck` (11/11).

Branch: `git checkout -b theme-editor/update-06-live-preview
theme-editor/update-05-preset-import`.
