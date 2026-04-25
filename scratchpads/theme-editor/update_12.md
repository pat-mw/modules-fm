# update_12 — inline preview + editor mode = published mode

## Goal

Replace the iframe-based theme preview with inline rendering, and
make the editor's mode toggle decide what the live tenant site
emits. Two artist-facing bugs fall out of this:

1. **Iframe doesn't update on warm edits.** Reproduced firsthand in
   the previous session: edit `--foreground` while on the Live tab,
   iframe stays frozen. The Components-tab toggle is the only way
   to push a snapshot. Multiple bug-fix rounds across update_06 →
   update_11 didn't land a stable architecture.
2. **Live site is "always dark" on dark-OS users.** The saved
   tenant CSS emits `:root { light } @media (prefers-color-scheme:
   dark) { :root { dark } }`. On any dark-mode OS, the `@media`
   block always wins — the editor's "Light" toggle had no effect on
   what visitors saw.
3. **Fonts also broken in iframe.** The bridge updates `<style>`
   for CSS vars but never adds `<link rel="stylesheet">` for newly
   picked Google Fonts. So `--font-display: "Fraunces"` reaches
   the iframe but the font face never loads.

## What changed

### Schema + persistence (type-only, no SQL migration)

- [packages/db/src/schema/core.ts](../../packages/db/src/schema/core.ts):
  `TenantTheme` gains an optional `defaultMode: 'light' | 'dark'`
  field. JSONB column accepts the new key without a migration;
  existing rows fall through as `'light'` at render time.
- [packages/tenant/src/theme.ts](../../packages/tenant/src/theme.ts):
  `themeUpdateInputSchema` accepts an optional `defaultMode`;
  exports `themeDefaultModeSchema` + `ThemeDefaultMode` type.
  `SerializableTheme` extended with `defaultMode`.
- [packages/orpc/src/routers/tenants.ts](../../packages/orpc/src/routers/tenants.ts) —
  `tenants.updateTheme` now persists `defaultMode` (defaulting to
  `'light'` when omitted) and returns it in the response payload.
- [apps/web/app/(platform)/dashboard/(shell)/theme/_actions.ts](../../apps/web/app/(platform)/dashboard/(shell)/theme/_actions.ts) —
  `commitTheme` accepts and returns `defaultMode`.
- [apps/web/collections/theme-draft.ts](../../apps/web/collections/theme-draft.ts) —
  `themeShapeSchema` adds optional `defaultMode`. `canonicalThemeJson`
  includes `defaultMode` in the comparison so toggling Light/Dark
  flips `isDirty`.

### Tenant render path (the dark-mode fix)

- [apps/web/app/s/[host]/layout.tsx](../../apps/web/app/s/[host]/layout.tsx) —
  switches `serializeThemeToCss(tenant.theme)` from default
  `'both-media'` to `tenant.theme.defaultMode === 'dark' ?
  'dark-only' : 'light-only'`. Saved theme always renders in the
  scheme the artist chose; no more `@media (prefers-color-scheme:
  dark)` fallback. Drops the `<ThemePreviewBridge>` mount and the
  `clientEnv` import since the iframe is gone.

### Shared block renderer

- [apps/web/lib/block-rendering/block-list-renderer.tsx](../../apps/web/lib/block-rendering/block-list-renderer.tsx) (new) —
  one shared server component used by:
  - the public tenant route ([app/s/[host]/[[...slug]]/page.tsx](../../apps/web/app/s/[host]/[[...slug]]/page.tsx)),
  - the page-builder preview ([preview/_components/preview-canvas.tsx](../../apps/web/app/(platform)/dashboard/pages/[pageId]/preview/_components/preview-canvas.tsx)),
  - the new theme-editor inline preview.
  Walks the registry / migration / schema-parse / `<Render>`
  chain. Optional `filterEnabledModules` flag — only the public
  route uses it. Deliberately no `'use client'`: when the public
  route imports it, the renderer + block `Render`s stay
  server-rendered for SEO. (Verified: raw `curl` of
  `http://demo.localhost:3000/` returns the hero block content
  baked into the HTML.)

### Inline preview panel

- [apps/web/app/(platform)/dashboard/(shell)/theme/_components/inline-site-preview-panel.tsx](../../apps/web/app/(platform)/dashboard/(shell)/theme/_components/inline-site-preview-panel.tsx) (new) —
  client component that:
  - Wraps content in `<div data-theme-preview>` with a sibling
    `<style>` containing
    `serializeThemeToCss(theme, { scope: '[data-theme-preview]', mode: ... })`.
    Layers `SHADCN_DEFAULTS[mode]` UNDER user vars so the override
    is authoritative for every shadcn variable inside the scope.
  - Toggles `.dark` class on the wrapper based on `mode`.
  - Renders blocks via `<BlockListRenderer>` — same component the
    public site uses.
  - Fetches non-default page data on demand via the browser oRPC
    client (`pages.getById` + `pageBlocks.listForPage`), caches
    per `pageId` in a ref.
  - "Open live" link points at the saved tenant URL with no
    preview gating.
- [apps/web/app/(platform)/dashboard/(shell)/theme/_components/theme-editor.tsx](../../apps/web/app/(platform)/dashboard/(shell)/theme/_components/theme-editor.tsx) —
  swaps `<SitePreviewPanel>` for `<InlineSitePreviewPanel>`.
  `mode` is now derived from `theme.defaultMode` (no separate
  state); `setMode` writes to `draft.defaultMode` so toggling
  flips `isDirty`. `save()` includes `defaultMode` in the
  `commitTheme` call.
- [apps/web/app/(platform)/dashboard/(shell)/theme/page.tsx](../../apps/web/app/(platform)/dashboard/(shell)/theme/page.tsx) —
  loads default page's blocks + meta, resolves the full
  `ResolvedTenant` via `resolveTenant(canonicalHost)`, computes
  `liveUrl`. Threads them to `<ThemeEditor>`.

### Refactors (extraction)

- [apps/web/app/s/[host]/[[...slug]]/page.tsx](../../apps/web/app/s/[host]/[[...slug]]/page.tsx) —
  inline block-render loop replaced with `<BlockListRenderer
  filterEnabledModules>`.
- [apps/web/app/(platform)/dashboard/pages/[pageId]/preview/_components/preview-canvas.tsx](../../apps/web/app/(platform)/dashboard/pages/[pageId]/preview/_components/preview-canvas.tsx) —
  same extraction, no filter (artist's draft preview shows blocks
  even from disabled modules, matching prior behavior).

### Deletions

- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/site-preview-panel.tsx` (iframe panel + postMessage publisher).
- `apps/web/app/s/[host]/_components/theme-preview-bridge.tsx` (tenant-side bridge).
- `apps/web/app/s/[host]/_components/` (now-empty dir).

## Decisions made

1. **No `system` mode.** Per the user's explicit choice, the
   editor's mode toggle is binary — Light or Dark. The saved
   tenant CSS uses `light-only` or `dark-only`. No
   `@media (prefers-color-scheme: dark)` fallback. A future
   class-based toggle slice can let visitors flip modes against
   the saved vars; for v2 the artist controls the rendered scheme
   directly.
2. **Extract `<BlockListRenderer>` in this slice.** Plan agent
   recommended deferring; user explicitly chose to extract. Three
   callers now share one renderer with one optional flag for the
   public-route filter. Public route stays SSR (verified).
3. **Inline panel's CSS scope: `[data-theme-preview]`** — not
   `:root`. The iframe panel used `:root` because the iframe
   document was the tenant root; the inline panel scopes overrides
   to the preview surface so dashboard chrome is unaffected. Same
   pattern as `<ComponentsPreviewPanel>`.
4. **Layer `SHADCN_DEFAULTS[mode]` under user vars in the inline
   panel.** Without this, vars the artist hasn't customised fall
   through to dashboard `:root` defaults — which are light-mode
   only — defeating the dark-mode toggle for unset vars. Same
   layering the old iframe panel did, just under a different
   scope.
5. **Mode derived from `theme.defaultMode` (no separate state).**
   Toggling Light/Dark calls `mutateDraft(d => d.defaultMode = next)`,
   which makes the dirty banner appear if the saved synced value
   differs. `themesEqual` compares `defaultMode` so it's the source
   of truth for both UI and isDirty.
6. **Page picker fetches uncached pages on demand via the browser
   oRPC client.** Default page server-loaded for instant first
   paint; switching pages costs one round-trip. Cached in a ref so
   toggling back is free.
7. **Branch off PR #43 tip; preserve PR #42 + #43.** Per the user's
   choice, no force-push or close-out — the prior PRs preserve
   scratchpad / agent-thinking history. New stacked PR off
   `theme-editor/update-11-local-first-draft`.

## Verification (this session, against running dev server)

| # | Check | Result |
|---|-------|--------|
| 1 | `pnpm typecheck` | 11/11 green |
| 2 | `pnpm -F @modules-fm/tenant test` | 176/176 passing |
| 3 | Public tenant SSR — `curl http://demo.localhost:3000/` returns hero block content baked in | "Hello from", "demo artist", "Welcome", "hero module" all present in raw HTML |
| 4 | Inline preview renders blocks | "Hello from the demo artist" + "Welcome" rendered directly in `[data-theme-preview]` |
| 5 | Color edit propagates synchronously | `--background = oklch(0.85 0.15 200)` → wrapper `getComputedStyle('--background')` reflects same; visible cyan in screenshot |
| 6 | Mode toggle flips wrapper | Click Dark → wrapper gains `.dark` class, `--background` flips to dark default; click Light reverts |
| 7 | Save in Light → tenant emits `:root { light }` only | `curl` shows tenant `<style>` block has only the light vars; 0 `@media` in tenant style block (the only `@media` in the response is Next's built-in 404 styling) |
| 8 | Save in Dark → tenant emits `:root { dark }` only | Same shape with dark vars; 0 `@media` in tenant style block |
| 9 | Page-builder preview unaffected | `/dashboard/pages/[pageId]/preview` still renders blocks via the shared `<BlockListRenderer>` |
| 10 | Font infrastructure works | After mutating `--font-display` to Fraunces, dashboard head's `<link>` rebuilt with `family=Fraunces…`; `[data-theme-preview]` `--font-display` reflected the new stack; Components preview's "Display heading" rendered in Fraunces serif (`getComputedStyle(h3).fontFamily === "Fraunces, ui-serif, serif"`). Hero block specifically uses Tailwind `font-bold` (inherits family from body), so its visible face doesn't change without a hero-block enhancement to consume `var(--font-display)`. That's separate from the preview infrastructure and out of scope for this slice. |

## Open questions / blockers

None. Two follow-ups deferred:

- **Class-based dark toggle.** Once a tenant site adds visitor-side
  light/dark switching, it'll need both schemes in the saved CSS
  with class selectors instead of media queries. The serializer
  already supports `'dark-as-root'` mode; would need a new mode
  like `'light-and-dark-class'` plus a `<script>` for the toggle.
  Not urgent.
- **ConflictPrompt for theme drafts.** v1 take-local on conflict
  is unchanged from update_11.

## State

complete — branch ready for PR open.

## For the next session

`update_12` ships the inline preview + the dark-mode bug fix as a
single stacked PR atop `theme-editor/update-11-local-first-draft`
(PR #43). Don't close PR #42 or #43 — they preserve scratchpad
history.

Natural follow-ups (separate slices):

- Class-based dark-mode toggle for tenant sites (visitor-controlled).
- ConflictPrompt mirror for theme drafts.
- Wire shadow tokens into `globals.css` `@theme inline` so shadcn
  primitives consume them (still listed in update_11).
