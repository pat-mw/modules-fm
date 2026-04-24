# update_03 — editor shell + colour/radius controls (both modes)

## Goal

Replace the `/dashboard/theme` EmptyState with a working editor:
mode switcher, grouped variable controls, a scoped shadcn-primitive
preview, and debounced auto-save. Covers every colour / radius var
from `SHADCN_VAR_NAMES` across light and dark modes.

Fonts get a dedicated picker card in update_04; preset paste lands
in update_05; the embedded live-site iframe preview lands in
update_06. Those all slot on top of this shell.

## Entry state

- Branch `theme-editor/update-03-editor-shell`, off
  `theme-editor/update-02-core-foundation` (PR #31).
- update_02 foundation merged in: `serializeThemeToCss`,
  `tenants.updateTheme`, `<style>` injection in the tenant layout.

## What changed

- **`apps/web/app/(platform)/dashboard/(shell)/theme/page.tsx`** —
  replaced the EmptyState with a server-component loader that
  resolves the current tenant, reads `tenant.theme`, and hands
  `initialTheme` to the client editor. Defensive narrowing on the
  JSONB shape so a malformed row degrades to "no overrides"
  rather than crashing the editor.
- **`apps/web/app/(platform)/dashboard/(shell)/theme/_actions.ts`** —
  new. Wraps `tenants.updateTheme`; returns a `Result` union
  per the convention shared with the pages editor.
- **`_components/theme-editor.tsx`** — new client orchestrator.
  Holds in-progress theme state + active mode; debounces saves at
  500ms (reset-on-change); `MODE_SHARED_VARS` (radius, font-*)
  write to both light + dark maps in a single `setVar` call so
  the artist never duplicates a radius edit; empty-after-trim
  removes the override key (a quick no-code-click way to reset).
- **`_components/mode-switcher.tsx`** — new. Segmented Light /
  Dark switcher built from the existing `Button` primitive (no
  Tabs dep in `packages/ui` yet — a future slice can swap to
  shadcn Tabs when added). `role="tablist"` +
  `aria-selected` on the active pill.
- **`_components/theme-controls-panel.tsx`** — new. Renders
  `THEME_VAR_GROUPS` (Surface / Actions / Data viz / Sidebar /
  Radius / Typography) with monospace `--var-name` labels,
  placeholder values pulled from `SHADCN_DEFAULTS[activeMode]`,
  and a per-var Reset icon-button. Input is key-pinned to the
  current value so external changes (Reset, preset import) flow
  back into the DOM.
- **`_components/components-preview-panel.tsx`** — new. Primary
  preview surface for update_03: shadcn primitives (buttons,
  card with input + label, muted text, chart palette, sidebar
  palette) wrapped in a `<div data-theme-preview>` island. The
  scoped CSS is built via `serializeThemeToCss(theme, {
  scope: '[data-theme-preview]', mode: activeMode === 'dark'
  ? 'dark-as-root' : 'light-only' })` so neither dashboard
  chrome nor the OS preference affects what's shown. The
  wrapper gets `.dark` when active so shadcn's own dark-mode
  class variants engage. The iframe live-site preview (update_06)
  will become the primary right-panel content; this
  components view stays around as the "Components" tab.
- **`_components/dirty-banner.tsx`** — new. "Saving… / Saved /
  Failed" inline pill. Minimal — theme edits are trivially
  reversible per-var, so no Save / Discard dance.

## Decisions made (as executed)

1. **No new shadcn Tabs dep.** `packages/ui` doesn't ship Tabs
   yet; a button-pair segmented control does the job and keeps
   this slice additive. Flagged for a future packages-ui sync.
2. **Blur-commit, not keystroke-commit.** `defaultValue` +
   `onBlur` with a `key`-pinned input: every keystroke lives in
   the native input state; blur lifts it to the parent. This
   keeps the debounced save from firing while the artist is
   still mid-type.
3. **Mode-shared edits propagate in one state update.** Editing
   `--radius` in light mode writes to both `vars.light.radius`
   and `vars.dark.radius` in the same `setState` call. This
   keeps the debounced save coherent — one round-trip with both
   sides already consistent — and matches every mainstream
   theme generator's UX (a single radius field, not two).
4. **Empty → reset shorthand.** Clearing an input and tabbing
   away removes the override for that key, same as clicking the
   Reset icon. Saves a click.
5. **Preview uses `dark-as-root` in dark mode.** Instead of
   emitting the `@media` wrapper, dark overrides land directly
   under the scope selector. The artist sees the current mode
   without having to flip their OS preference. (Production
   tenant renders use `both-media` — those paths are unchanged.)
6. **Debounce reset on every keystroke / click.** A 500ms timer
   with cancel-and-reschedule. This bundles a burst of edits
   into a single server round-trip; the `bustTenantCaches`
   inside the procedure is non-trivial so batching matters.

## Runtime verification

Login as `pat@modules.fm`, navigate to `/dashboard/theme`:

1. **Initial load** — editor renders with mode switcher set to
   Light, all SURFACE / ACTIONS / DATA VIZ / SIDEBAR / RADIUS /
   TYPOGRAPHY groups visible, every row showing its shadcn
   default as a placeholder, Reset icon dimmed (no override).
   Preview panel (right side on wide viewports, below on narrow)
   shows the unthemed shadcn palette. ✓
2. **Light edit** — filled `--primary = oklch(0.55 0.25 260)`
   (purple-blue), blurred. Preview panel's primary `<Button>`
   colour shifts immediately; `[data-theme-preview]` style tag
   contains `--primary:oklch(0.55 0.25 260);`. ✓
3. **Persisted** — after debounce, `curl demo.localhost:3000/`
   returns `<style>:root{--primary:oklch(0.55 0.25 260);}</style>`
   (no dark block — nothing to serialise). ✓
4. **Mode switch** — clicking Dark flips the preview panel to
   near-black background, the primary input clears and its
   placeholder flips to the shadcn dark default
   (`oklch(0.922 0 0)`). `.dark` class on the preview wrapper
   engages shadcn's dark-mode variants. ✓
5. **Dark edit + shared radius** — filled `--primary =
   oklch(0.75 0.2 200)` (cyan), then `--radius = 1.25rem`,
   blurred. `curl` returns:
   ```
   <style>:root{--primary:oklch(0.55 0.25 260);--radius:1.25rem;}
   @media (prefers-color-scheme:dark){:root{--primary:oklch(0.75 0.2 200);--radius:1.25rem;}}</style>
   ```
   Radius is in both blocks (shared-var write confirmed). ✓
6. **Reset** — Reset on `--primary` in dark mode. Debounce
   fires. `curl` returns:
   ```
   <style>:root{--primary:oklch(0.55 0.25 260);--radius:1.25rem;}
   @media (prefers-color-scheme:dark){:root{--radius:1.25rem;}}</style>
   ```
   Dark primary dropped, light primary retained, shared radius
   retained. ✓
7. **Cleanup** — ran the verify-theme-injection script with
   `reset` to return the demo tenant to an empty theme.
8. **`pnpm typecheck`** 11/11 green.
9. **`pnpm -F @modules-fm/tenant test`** 126 passing (unchanged
   from update_02 — the editor lives in `apps/web` so tests
   weren't extended here).

## Open questions / blockers

None. Save-state indicator (Saving / Saved / Failed) is wired
but the in-session test clicked through edits fast enough that
the banner flashed between snapshot reads; the flow itself is
confirmed via curl-verification of persistence.

## State

complete — editor shell landed, runtime-verified end-to-end
(edit → debounce → save → tenant site reflects the change),
typecheck green.

## For the next session

Start update_04 — fonts first-class. Plan section "Fonts"
owns the detail. Key pieces:

- New `packages/tenant/src/fonts.ts` with `CURATED_GOOGLE_FONTS`
  (~25 families with label / family / category / stack),
  `parseFontFamily`, `googleFontsHref`, `extractFontFamilies`.
- New unit tests in `packages/tenant/src/fonts.test.ts`.
- `FontPickerCard` client component in the editor — combobox
  grouped by category, free-form custom input, writes to both
  light + dark (fonts are shared like radius).
- Tenant layout emits a `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?…">` for the selected families
  so the font actually renders, not just the CSS variable.
- Same effect mirrored in the dashboard so the preview panel's
  typography reflects the artist's choice in real time.

Pre-flight: `supabase status`, `pnpm typecheck`,
`pnpm -F @modules-fm/tenant test`.

Branch: `git checkout -b theme-editor/update-04-fonts
theme-editor/update-03-editor-shell`.
