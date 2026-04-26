# update_15 — apply tenant theme to Page Editor + Page Preview

## Goal

Both dashboard preview surfaces — the **Page Editor** canvas
(`/dashboard/pages/[pageId]`) and the standalone **Page Preview**
(`/dashboard/pages/[pageId]/preview`) — were rendering blocks in
plain shadcn defaults instead of the tenant's saved theme. Fix
the gap so they apply the theme the same way the theme editor's
inline preview and the production tenant site do.

User-reported during update_14 session.

## Branch

Stacked off `theme-editor/update-14-font-picker` (PR #47), so
this PR's `--base` is `theme-editor/update-14-font-picker`.

## What changed

### A) Shared helper

- New [apps/web/lib/theme-preview.ts](../../apps/web/lib/theme-preview.ts) —
  `computeDashboardPreviewAssets(theme, mode)` and
  `computeDashboardPreviewAssetsFromSaved(theme)` returning
  `{ css, fontsHref, isDark, mode }`. Centralises the
  SHADCN_DEFAULTS layering (`{...SHADCN_DEFAULTS[mode],
  ...userVars}`) and the scope/mode selection (`scope:
  '[data-theme-preview]'`, mode: `'dark-as-root'` for dark or
  `'light-only'` for light) that the theme editor preview
  already uses.
- Exports `THEME_PREVIEW_SCOPE = '[data-theme-preview]'` so call
  sites can reference the contract.

### B) Page Editor wiring

- [apps/web/app/(platform)/dashboard/pages/\[pageId\]/page.tsx](../../apps/web/app/(platform)/dashboard/pages/[pageId]/page.tsx) —
  RSC computes preview assets from `tenantContext.theme` after
  resolving the tenant; passes as `themePreview` prop.
- [\_components/builder-types.ts](../../apps/web/app/(platform)/dashboard/pages/[pageId]/_components/builder-types.ts) —
  new `ThemePreviewAssets` type, added to `BuilderProps`.
- [\_components/builder.tsx](../../apps/web/app/(platform)/dashboard/pages/[pageId]/_components/builder.tsx) —
  forwards `themePreview` to `<Canvas>`.
- [\_components/canvas.tsx](../../apps/web/app/(platform)/dashboard/pages/[pageId]/_components/canvas.tsx) —
  emits `<style>` + `<link>`; wraps the scrollable block area in
  `<div data-theme-preview="" className={cn('bg-background
  text-foreground flex-1 overflow-y-auto', isDark && 'dark')}>`.
  Moves the breadcrumb header's `bg-background` from the
  surrounding `<main>` (now untyped, picks up dashboard chrome)
  to the header itself, so the canvas's themed scroll body and
  the dashboard's header bar don't share a background var.

### C) Page Preview wiring

- [preview/page.tsx](../../apps/web/app/(platform)/dashboard/pages/[pageId]/preview/page.tsx) —
  same compute-and-pass pattern.
- [preview/\_components/preview-canvas.tsx](../../apps/web/app/(platform)/dashboard/pages/[pageId]/preview/_components/preview-canvas.tsx) —
  emits `<style>` + `<link>`; wraps the `<main>` element
  directly with `data-theme-preview=""` and the conditional
  `.dark` class. The PreviewTopBar stays outside the scope, so
  it remains dashboard-chrome-styled.

## Decisions made

1. **Saved theme, not local-draft.** The page editor and
   preview pages render the persisted `tenant.theme`. If the
   user has unsaved theme draft in the theme editor, it does
   NOT flow to these surfaces. Rationale: those pages are for
   editing PAGE content, not THEMES; the theme editor's own
   preview is where draft theme belongs. Predictable and
   server-rendered.
2. **Server-side compute, client-side emit.** Both RSC
   `page.tsx` files call the helper and pass the resulting
   strings across the boundary. The client component drops them
   into `<style>` and `<link>` via the same pattern the theme
   editor uses. Avoids a client-side `useMemo` for content
   that's deterministic from saved state.
3. **Scope only the block-rendering area, not the whole
   surface.** The page editor's breadcrumb header and the
   preview's top bar are dashboard chrome — they don't take the
   tenant theme. This mirrors the theme editor's inline preview
   (which scopes to the block area, with the page picker chrome
   outside).
4. **Helper returns the same shape both call sites need.**
   `{ css, fontsHref, isDark, mode }` covers every consumer.
   `mode` isn't strictly used by current call sites but is
   trivial to expose and may help downstream UI bits.
5. **Did NOT refactor the theme editor's inline preview to use
   the helper.** The theme editor uses an editor-driven `mode`
   prop (the toggle, which can diverge from `defaultMode`).
   Refactoring would mean threading the same helper signature
   through; small win, larger blast radius. Leave as a future
   cleanup — the duplication is now isolated to one file
   (`inline-site-preview-panel.tsx`).

## Verification

- `pnpm typecheck` → 11/11 green
- Browser via `pnpm dev`:
  - `/dashboard/pages/<id>` (page editor): canvas renders blocks
    against the tenant theme. Saved theme is dark mode → canvas
    shows dark navy bg, light text, "Hello from the demo
    artist" in Outfit (display), body text in Inter (sans).
    Dashboard chrome (Blocks palette, Inspector, breadcrumb
    header) stays dashboard-styled.
  - `/dashboard/pages/<id>/preview`: same theme applied to the
    `<main>` block area. Top bar stays dashboard chrome.
  - DOM verified via `preview_eval`:
    - 1 `[data-theme-preview]` wrapper per page
    - `wrapper.classList.contains('dark') === true` (saved
      defaultMode is dark)
    - `getComputedStyle(wrapper).backgroundColor === oklch(0.2077 …)`
      (dark-mode background var)
    - `<link>` href contains `family=Inter&family=Outfit`
  - Theme editor (`/dashboard/theme`) inline preview still
    works — light/dark toggle still allows switching modes
    independently of `defaultMode`.
- 0 console errors, 0 warnings

## Gotchas observed

- **CSS specificity:** Tailwind `bg-background` on the wrapper
  resolves `--background` from the closest scope. Inside
  `[data-theme-preview]`, that's the tenant's; outside, it's
  the dashboard's `:root`. The seam between them is at the
  wrapper boundary; works as long as no DOM element straddles.
- **`@modules-fm/tenant/theme` is server + client safe** —
  confirmed by typecheck. Both `serializeThemeToCss` and
  `extractFontFamilies` work in RSCs.
- **`tenant.theme` shape:** `resolveTenant()` returns
  `ResolvedTenant` with a `theme: SerializableTheme` field
  guaranteed (defaults to `{}` for fresh tenants). Helpers
  handle empty `vars` correctly — emits the SHADCN_DEFAULTS
  unchanged, no `<link>` (no fonts), `isDark: false`.

## Open questions / parked follow-ups

- **Refactor the theme editor's inline preview** to use the
  same helper. Small change but needs care — the editor's mode
  toggle is independent of `defaultMode`. Could land as a
  one-line refactor in update_16 or later.
- **Does the page editor canvas need a "currently editing
  mode" toggle** like the theme editor has? Right now the
  canvas always shows `defaultMode`. If the user wants to see
  how their page looks in the *other* mode, they'd have to
  flip `defaultMode` in the theme editor. Probably out of
  scope for this slice.
- **`max-w-4xl` constraint on the canvas inner container.**
  Pre-existing — the page builder's canvas has a max-width
  while the preview / production renders full-width. Stays as
  is for this slice.

## State

complete — pushed (PR pending). Two surfaces verified in
browser; theme + fonts apply correctly; dashboard chrome
unaffected.

## For the next session

Stack continues: update_16 = shadow controls, update_17 =
spacing + tracking + secondary fonts (font-serif + font-mono).
This update_15 closes the user-flagged gap from update_14.
