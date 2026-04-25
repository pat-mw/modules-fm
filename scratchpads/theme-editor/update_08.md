# update_08 — accept tweakcn / Tailwind-v4 extras on paste

## Goal

Lossless paste from real-world tweakcn output. Before this slice,
`parseThemePreset` rejected every var outside the editor-exposed
curated set (36 names) — pasting a tweakcn export warned-and-skipped
the v4 shadow scale, secondary typography slots, tracking, and
spacing tokens (~28 vars dropped on the floor in a typical paste).

This update splits the var sets in two:

- **`SHADCN_VAR_NAMES`** stays the curated, editor-exposed set. The
  controls panel + font picker still iterate this list.
- **`ACCEPTED_VAR_NAMES`** = curated + 23 extras the parser accepts,
  the Zod gate validates, the serialiser walks, and storage retains.
  Extras have no UI control today — they round-trip losslessly
  through `tenants.theme` and emit on the tenant `<style>` tag, but
  no shadcn primitive consumes them yet.

The rendering wiring (extending `globals.css`'s `@theme inline` block
to map `--shadow-2xs` etc. to their `var(--…)` defaults so shadcn
primitives consume them) is deliberately **deferred** to a future
`update_12` slice. Bundling that into update_08 would expand the
diff into every shadcn primitive and risk visual regressions across
the dashboard chrome, which is themed by the same `globals.css`.

## What changed

- `packages/tenant/src/theme.ts`:
  - Added `ACCEPTED_EXTRA_VAR_NAMES` (23 entries: `font-serif`,
    `font-mono`, the six-item Tailwind tracking scale, `spacing`,
    six shadow sub-component vars, the eight-item shadow scale).
  - Added `ACCEPTED_VAR_NAMES` = `[...SHADCN_VAR_NAMES,
    ...ACCEPTED_EXTRA_VAR_NAMES]`.
  - Added `AcceptedVarName` and `AcceptedExtraVarName` types.
  - Added `isAcceptedVarName` predicate.
  - `varNameSchema` now enumerates `ACCEPTED_VAR_NAMES` so the
    Zod gate at `tenants.updateTheme` permits every accepted name.
  - `ParsedVarMap`, `SerializableTheme`, and `VarEntry` widen to
    use `AcceptedVarName` so the parser, the serialiser's
    `collectEntries` walk, and the canonical-JSON helper preserve
    extras.
  - `MAX_TOTAL_KEYS` recomputed against `ACCEPTED_VAR_NAMES.length`
    (now 118 vs the prior 72 — fits the 104-key tweakcn fixture
    with headroom).
  - `parseThemePreset`'s `normaliseMap` swaps `isShadcnVarName`
    → `isAcceptedVarName`, so the unknown-var warning only fires
    for names outside the wider set.
  - `isShadcnVarName` is unchanged (still strict / curated). The
    UI components that gate on "this is something the editor
    knows how to render" keep using it.

- `packages/tenant/src/theme.test.ts` — +16 tests (160 → 176):
  - `isAcceptedVarName`: accepts curated + extras, rejects unknown,
    asserts curated ⊂ accepted, asserts extras ∩ curated = ∅.
  - `parseThemePreset — tweakcn fixture`: loads the fixture below,
    asserts `ok === true`, **`warnings.length === 0`**, both schemes
    populated, every extra (font-serif/mono, shadow scale + sub-
    components, tracking-normal, spacing) preserved with exact
    expected values, and the serialiser emits the extras.
  - `drift — accepted extras vs CSS-declared tokens`: builds the
    set of names declared in `globals.css` (`:root`, `.dark`, every
    `@theme inline` block) plus `preset.css`'s `@theme` block;
    asserts the storage-only list equals the documented 23-item
    gap. A future contributor adding shadow tokens to globals.css
    `@theme inline` will see this fail with a clear message about
    which entry to remove from the expected list.

- `scratchpads/theme-editor/fixtures/tweakcn-paste.css` (new) —
  canonical real-world tweakcn export (Catppuccin-style olive theme
  with serif/mono fonts and full shadow scale). Used as the
  lossless-paste smoke fixture.

- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/theme-editor.tsx`:
  - In-memory `VarMap` storage type widens
    `Partial<Record<ShadcnVarName, string>>`
    → `Partial<Record<AcceptedVarName, string>>`.
  - Setter / resetter callbacks (`setVar`, `resetVar`) stay narrow
    on `ShadcnVarName` since UI controls only ever edit curated
    names. Extras flow through storage and the serializer
    untouched.
  - `Object.entries(map)` casts at the apply-preset call site
    update `as ShadcnVarName` → `as AcceptedVarName`.

- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/preset-import-card.tsx`:
  - Same VarMap widening. Diff-preview comparator casts updated.

The other editor consumers (`theme-controls-panel.tsx`,
`font-picker-card.tsx`, `site-preview-panel.tsx`,
`components-preview-panel.tsx`) compile unchanged — TypeScript's
structural compatibility handles the wider record being passed
through prop types narrowed to `Partial<Record<ShadcnVarName,
string>>` (every required key is optional, so the wider shape is a
valid value).

## Decisions made

1. **Tracking scale is the full Tailwind v4 set, not just
   `tracking-normal`.** The fixture only emits `tracking-normal`,
   but shadcn-studio / shadcndesign / jln.dev emit the full
   six-item scale. Adding all six keeps the parser robust against
   the wider ecosystem without bloating the diff (just six string
   literals).

2. **Bare `--shadow` (no suffix) is a first-class extra.** The
   tweakcn export emits both `--shadow-md` AND a bare `--shadow`
   (the default shadow in Tailwind v4). Previously this would have
   warn-and-skipped because the parser's `normaliseMap` strips
   leading `--` and lowercases — yielding the key `shadow`, which
   wasn't in any set. Now `'shadow'` is in `ACCEPTED_EXTRA_VAR_NAMES`.

3. **Soft drift assertion (snapshot of the gap), not a strict
   "every accepted name renders" check.** The user's brief asked
   for the latter, but the same brief explicitly defers rendering
   wiring out of this slice. A strict check would fail today by
   design. The snapshot shape gives us the same value (a future
   contributor adding shadow tokens to `@theme inline` sees the
   list shrink) without forcing the rendering wiring into this PR.

4. **Editor consumers keep narrow setter/resetter callback
   types.** UI controls only ever edit curated names; widening the
   callback to `AcceptedVarName` would falsely imply the controls
   panel can edit `--tracking-tighter`. Storage maps widen,
   callback signatures stay narrow.

5. **Branch base is `theme-editor/update-07-docs-closeout`, not
   `main`.** The brief said "off `main`" but PRs #30–#36 haven't
   merged yet — branching off bare main would leave update_08
   modifying files that don't exist on its base. Stacked on the
   close-out branch instead, per the workstream's existing
   "stack PRs, don't pile" pattern.

## Open questions / blockers

None. The render-wiring follow-up is documented but not
load-bearing for this slice.

## State

complete — branch ready for PR open.

## For the next session

Three slices remain in the workstream plan:

- **update_10** (Dialog wrap for preset paste). Stacks on
  `theme-editor/update-08-accept-tweakcn-extras` since both touch
  `preset-import-card.tsx`. Small, contained.
- **update_09** (sticky dashboard shell). Stacks off `main` (or
  `update-07-docs-closeout` until that merges) since it doesn't
  touch theme-editor files. Cross-cutting; needs careful walk
  through every dashboard route.
- **update_11** (local-first draft + Save / Publish). Biggest
  slice. Stacks on update_10. Includes the live-preview bug
  investigation as Step 1.

Plan file: `~/.claude/plans/theme-editor-follow-up-workstream-mighty-hoare.md`.
The user-approved plan calls for `update_10` next.

Pre-flight: `supabase status || supabase start`,
`ln -sf ../../../.env.local .env.local`,
`pnpm install --frozen-lockfile`, `pnpm typecheck` (11/11),
`pnpm -F @modules-fm/tenant test` (176, up from 160).
