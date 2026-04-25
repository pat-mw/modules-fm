# update_14 — font picker rebuild (full Google Fonts + searchable)

## Goal

Replace the old `DropdownMenu`-over-31-curated-families font picker
with a `cmdk`-based searchable combobox over the **full Google
Fonts catalogue** (~1929 families). Curated 31 stays as a
"Featured" group at the top; the rest are grouped by category.
Per-family preview rendering is lazy — only currently-loaded
families render in their own font, otherwise we'd flood the
dashboard with 1929 stylesheet requests.

## Branch

Off `main` (PRs #43 → #45 merged just before this slice started),
so update_14 is a clean fresh branch:
`theme-editor/update-14-font-picker`. PR base: `main`.

## What changed

### A) Data layer

- New [packages/tenant/src/google-fonts.ts](../../packages/tenant/src/google-fonts.ts) —
  AUTO-GENERATED. 1929 entries (`{ family, category }`),
  alphabetised. ~129 KB raw, ~30 KB gzipped. Subpath-exported so
  the tenant `s/[host]/layout.tsx` server consumer doesn't pull
  it.
- [packages/tenant/src/fonts.ts](../../packages/tenant/src/fonts.ts) —
  `FontCategory` widened to include `'handwriting'` (was 4
  values, now 5 — matches Google's taxonomy). Added
  `buildFontStack(family, category)` for non-curated families:
  same shape as curated stacks (`'"X", ui-..., ..., generic'`).
  `display` heuristically falls back to `system-ui, sans-serif`.
- [packages/tenant/src/fonts.test.ts](../../packages/tenant/src/fonts.test.ts) —
  6 new tests covering each `buildFontStack` category branch +
  quote escaping. Existing 18 tests untouched.

### B) Refresh script

- New [packages/tenant/scripts/refresh-google-fonts.ts](../../packages/tenant/scripts/refresh-google-fonts.ts) —
  Fetches `https://fonts.google.com/metadata/fonts` (the
  undocumented-but-stable endpoint Google's own font selector
  uses; no API key required). Zod-parses to fail loud on schema
  drift. Verifies every curated family is present; loud error
  if Google renames one (e.g. `Source Sans Pro` → `Source Sans 3`).
  Sorts alphabetically, writes via the shared formatter.
- New [packages/tenant/scripts/google-fonts-codegen.ts](../../packages/tenant/scripts/google-fonts-codegen.ts) —
  Pure `formatGoogleFontsFile(fonts)` helper, mirrors the
  `mount-paths-codegen` pattern. Shared between the writer
  (`fonts:refresh`) and the drift check.
- `pnpm --filter @modules-fm/tenant fonts:refresh` is manual;
  intentionally NOT wired into CI to avoid forcing a refresh
  every time Google adds a font.

### C) Drift check (CI)

- New [packages/tenant/scripts/check-fonts-drift.ts](../../packages/tenant/scripts/check-fonts-drift.ts) —
  OFFLINE drift check. Verifies every curated family is in the
  snapshot, then re-runs the formatter on the committed
  `ALL_GOOGLE_FONTS` data and byte-compares to the file. Catches:
  - Hand-edits to `google-fonts.ts`
  - Formatter changes without a fresh `fonts:refresh`
  - Curated/snapshot rename mismatches
  Does NOT catch: stale data vs Google's latest catalogue
  (intentional — that's a manual refresh decision, not a CI gate).
- New `pnpm tenant:check-fonts-drift` root script + matching
  turbo task.
- New CI step in [.github/workflows/ci.yml](../../.github/workflows/ci.yml)
  after `Check vercel.json drift`. No env placeholders needed —
  the tenant package has no env-validating import chain.

### D) Picker UI rewrite

- [apps/web/app/(platform)/dashboard/(shell)/theme/_components/font-picker-card.tsx](../../apps/web/app/(platform)/dashboard/(shell)/theme/_components/font-picker-card.tsx) —
  rewritten. Highlights:
  - `Popover` + `Command` (cmdk) replaces `DropdownMenu`.
  - `CommandInput` for live fuzzy search.
  - Groups: `Featured` (31 curated, leading) → `Sans serif` /
    `Serif` / `Display` / `Monospace` / `Handwriting` (non-curated
    families, deduped against curated by family-name set) →
    `Custom…` row at the bottom.
  - `CommandList` `max-h-[24rem]` (~12 rows) — wider than cmdk's
    300px default for the much larger list.
  - Lazy preview rendering: `loadedFamilies = new Set(extractFontFamilies(theme))`
    derived from current theme; items conditionally apply
    `style={{ fontFamily: stack }}` only if their family is in
    that set. Verified live: 1930 total items (31 + 1898 + 1
    Custom), only 2 styled (currently-selected Onest + Geist).
  - Selecting a curated font writes the curated stack; selecting
    a non-curated one writes `buildFontStack(family, category)`.
  - Custom… escape hatch unchanged — still flips to free-text
    input + "Back" button.
  - Trigger button still shows the current family in its own
    family (load-bearing: only works because the current value
    is always in `extractFontFamilies` and therefore loaded by
    the preview-link hook — comment added near the trigger).

### E) Package + workspace plumbing

- [packages/tenant/package.json](../../packages/tenant/package.json) —
  added `./google-fonts` subpath export, `tsx` devDep
  (`^4.19.2`, matching `packages/db`), and `fonts:refresh` +
  `fonts:check-drift` scripts.
- [package.json](../../package.json) — root scripts
  `tenant:fonts-refresh` and `tenant:check-fonts-drift` (turbo
  --filter @modules-fm/tenant).
- [turbo.json](../../turbo.json) — registered `fonts:refresh`
  + `fonts:check-drift` tasks (`cache: false`).

## Decisions made

1. **Public undocumented endpoint over the official Google
   Fonts Developer API.** No API key friction for contributors;
   stable in practice (used by Google's own font selector).
2. **Snapshot data lives in `google-fonts.ts`, helpers in
   `fonts.ts`.** Subpath split keeps the ~130KB data out of the
   tenant render path. `buildFontStack` lives in `fonts.ts`
   because the picker references it from both branches (curated
   passes through `font.stack`, non-curated calls the helper).
3. **`FontCategory` widened to 5 values, not split into two
   types.** `CURATED_GOOGLE_FONTS_BY_CATEGORY` gets an empty
   `handwriting: []` entry; existing test stays green; future
   curated handwriting additions need no plumbing.
4. **Drift check is offline.** Re-fetching from Google in CI
   would fail every week (Google adds fonts often). The check
   verifies internal consistency only; data freshness is a
   manual `fonts:refresh` decision.
5. **`display` category falls back to `system-ui, sans-serif`
   heuristically.** Google's `display` is a taxonomy bucket
   spanning serif, sans, and decorative faces — perfect mapping
   isn't possible without per-family inspection. The CDN serves
   the actual face correctly; the fallback only shows when the
   font fails to load.
6. **No virtualization library added.** cmdk renders all 1930
   items and toggles via `display:none` on filter mismatch.
   Browsers handle that fine. If perf becomes an issue,
   `shouldFilter={false}` + manual top-N slicing is the
   incremental escape hatch; `react-virtual` would be a heavier
   add and would be the workspace's first virtualization dep.

## Verification

End-to-end via `pnpm dev` against the prod-pointing `.env.local`
(no migrations / schema changes in this slice, so prod is fine):

- `pnpm typecheck` → 11/11 green
- `pnpm --filter @modules-fm/tenant test` → 24 fonts tests
  (was 18, +6 for `buildFontStack`); 158 theme tests untouched;
  182 total pass
- `pnpm --filter @modules-fm/tenant fonts:refresh` → wrote 1929
  families, no curated drift
- `pnpm tenant:check-fonts-drift` → ✓ up-to-date
- Browser: `/dashboard/theme` → Typography tab → Body picker →
  popover opens with Featured + 5 category groups → search "onest"
  filters to Onest first → click Onest → trigger reads "Onest"
  in Onest family, dashboard `<link>` URL contains
  `family=Onest`, live preview pane re-renders in Onest
- Lazy preview asserted via `preview_eval`: 1930 items rendered,
  exactly 2 styled (`Onest`, `Geist` — the currently-selected
  pair)
- Custom… → free-text input flips correctly; "Back" returns
- Discard → dirty banner clears, saved values intact
- Console: 0 errors, 0 warnings

## Open questions / parked follow-ups

- **"Back" in custom mode also calls `resetVar`.** Pre-existing
  UX surprise — clicking Back discards the custom value rather
  than just dismissing custom mode. Not fixed in update_14;
  consider for a polish slice.
- **Custom-mode auto-exit when primary matches a Google
  family.** Pre-existing. With the bigger snapshot, more custom
  values will hit `findCuratedByFamily` → exit custom mode
  unexpectedly. Worth revisiting alongside the sticky-custom
  question.

## Next-session follow-up: theme not applying in Page Editor / Page Preview

**User-reported during this session.** The tenant theme is
correctly applied on:
- The theme editor's own inline preview (`/dashboard/theme`)
- The production tenant site (`/s/[host]/...`)

But it is **not** applied on:
- The **Page Editor** (`/dashboard/pages/[id]` or wherever the
  block-editing surface lives)
- The **Page Preview** (the standalone block-preview surface
  used elsewhere in the dashboard)

Both surfaces should mount the user's theme the same way the
theme editor's preview does: `serializeThemeToCss` + a
`<style>` injection scoped to the preview surface, plus the
matching Google Fonts `<link>` injection (mirroring
`useFontsPreviewLink`).

This is a follow-up slice in its own right — call it
**update_15-or-later — apply theme to all dashboard preview
surfaces**. Out of scope for update_14 (which is
font-picker-only) but recorded here so the next session picks
it up. Slice plan from update_13's handoff (shadow controls,
spacing/tracking, secondary fonts) still stands; the user can
sequence this fix wherever it fits — likely high priority since
the inconsistency is visible to anyone editing pages.

Pointers for whoever picks it up:
- Theme editor preview: see `theme-editor.tsx` and
  `inline-site-preview-panel.tsx`. The `<style>` block + font
  `<link>` injection pattern is in
  `font-picker-card.tsx::useFontsPreviewLink` and the panel's
  own `<style dangerouslySetInnerHTML>`.
- Tenant render path: [apps/web/app/s/\[host\]/layout.tsx](../../apps/web/app/s/[host]/layout.tsx) —
  the canonical implementation (server-rendered).
- The same data source feeds both: `tenants.theme` JSONB +
  `serializeThemeToCss` from `@modules-fm/tenant/theme`.

## State

complete — pushed (PR pending). Picker rewritten end-to-end,
drift check wired into CI. One user-flagged follow-up (theme on
Page Editor / Preview) recorded for next session.

## For the next session

The slice plan from update_13's handoff still stands:
- **update_15 — shadow controls** (or whatever number you start at)
- **update_16 — spacing + tracking + secondary fonts**

Layered on top of those, the new entry from this session:
- **theme-on-page-surfaces** — apply the tenant theme inside the
  Page Editor and standalone Page Preview, matching the
  theme-editor preview behaviour. See "next-session follow-up"
  section above.

Branch off `main` (or whichever update_15 branch lands first if
they merge in series).
