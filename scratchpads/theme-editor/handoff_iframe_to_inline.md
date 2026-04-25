# Handoff — drop the iframe, render blocks inline like the Page Editor

## TL;DR

The current `<SitePreviewPanel>` uses an iframe + `postMessage` bridge
to render the live tenant site with theme overrides. After multiple
rounds of bug-fixing (origin allowlist, message-listener races, CSS
cascade order, override placement in head vs body, etc.) the iframe
preview is **still not reliably reflecting theme edits in real time**
— at best it lags, at worst it stays locked.

**The user's call**: ditch the iframe approach entirely. Render the
artist's actual blocks **directly inline** in the theme page, the
same way the Page Editor's preview does. CSS variable overrides
applied at the dashboard origin's `:root` will theme inline blocks
just as effectively as they would the iframe — and there's no
cross-origin postMessage bridge to manage.

## What's wrong with the iframe approach

| Issue | What we tried |
|---|---|
| Listener torn down on every css change (rebinding race) | Stabilised `pushSnapshot` via refs; listener now binds once per `tenantOrigin`. Helped, didn't fully fix. |
| Override `<style>` placed in `<head>`, but server tenant theme `<style>` lives in `<body>` → cascade lost | Append override to `document.body` instead of head. E2E test showed this fixed the cascade in isolation, but real-time edits still don't propagate reliably. |
| Bridge cleanup wiping override on HMR re-runs | Removed cleanup of `<style>` and `.dark` class on effect re-runs. Bridge component leaves them alone now. |
| Ready handshake racing dashboard listener | Bridge re-posts ready at 50/200/500/1000/2000 ms. Dashboard also pushes on iframe `onLoad`. |
| OS-preference dark mode bleeding through unset vars | Override now layers `SHADCN_DEFAULTS[mode]` UNDER user edits so override is authoritative for every shadcn var. |
| Cross-origin between dashboard (`localhost:3000`) and iframe (`demo.localhost:3000`) makes inspection awkward | Used Playwright's `page.frames()` API to inspect iframe across origins — this only helps the test, not the user-facing bug. |

The Playwright E2E test at `/tmp/pw-test/test.mjs` *did* report all
9 assertions passing on a single fresh navigation. But the user
observes that when they actually edit colours in the dashboard,
the iframe still doesn't update. The test catches a clean cold
start; the actual bug appears in the warm-edit flow, possibly in
how the iframe document handles repeated postMessage updates after
an HMR cycle, or in how Next.js styled-jsx insertions race with
the bridge's body-appended `<style>`. We've spent enough rounds
chasing this — the architecture is the problem.

## The new direction — inline preview

**Render the artist's actual blocks directly in the theme page**,
inside a scoped wrapper that has the in-progress theme CSS vars
applied. Same data as the Page Editor uses. Same component tree.
No iframe, no postMessage, no cascade tricks.

### What to copy from the Page Editor

- `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/`
  contains the inline canvas. Specifically look at how the canvas
  renders a list of blocks server-side (or via React Server
  Components hydrated client-side) using the module registry.
- `packages/modules/` exports the block components with their
  config schemas. Each block is a React component that accepts
  `config` and renders.
- The page-builder canvas iterates `blocks` (from
  `pageBuilderDraftCollection`) and renders each via the registry
  lookup.

### What changes for the theme editor

Rather than `<SitePreviewPanel>` with an iframe:

```tsx
<ThemePreviewPanel
  draftTheme={theme}      // from themeDraftCollection
  mode={mode}
  pageId={selectedPageId} // pageId switcher (reuse page list)
  blocks={pageBlocks}      // server-loaded for the selected page
/>
```

Inside `<ThemePreviewPanel>`:

1. A scope wrapper element with a `data-theme-preview` attribute
   (or just a class) that has the draft theme's CSS vars applied
   inline via `style={{ ['--primary']: …, ['--background']: …, … }}`
   or via a `<style>` tag scoped to the wrapper.
2. Inside the wrapper, render the blocks the same way the Page
   Editor does — iterate the `blocks` array, look up each by
   `moduleSlug + blockSlug` in `MODULE_REGISTRY`, render it with
   its `config`.
3. Mode toggle: add/remove a `dark` class on the scope wrapper.
   shadcn primitives respect `.dark` via Tailwind v4's
   `@custom-variant dark`.

### Why this works

- **No cross-origin.** Theme vars live in the dashboard's own DOM.
  CSS cascade is local and predictable.
- **No postMessage.** State flows through React props. Edit a var
  → re-render → vars change → blocks re-render with the new
  computed styles. Synchronous, no latency, no race conditions.
- **Same components as production.** The blocks rendered in the
  preview ARE the blocks the visitor sees. No drift between
  preview and live.
- **Mode toggle is trivial.** Just a class on the scope wrapper.

### What about the live tenant site (the "Open live" button)?

Keep the "Open live" link to the tenant URL. That's the artist's
"see the saved theme on the real site" affordance. The inline
preview is the **draft** preview; the live URL is the saved-state
preview. After Save, both match.

### What about pages the artist hasn't built yet?

The page picker shows their published pages (or all pages). On
empty tenants, fall back to a "Components" tab (the
`<ComponentsPreviewPanel>` from update_03 already exists and
works — it scopes shadcn primitives under `[data-theme-preview]`
with `serializeThemeToCss(theme, { scope: '[data-theme-preview]' })`).
That tab is unchanged.

## What stays / what goes

### Keep
- `<ThemeEditor>` — local-first draft, Save/Discard banner,
  beforeunload, mode switcher, controls panel, font picker, preset
  importer. All the editor mechanics work fine.
- `<ComponentsPreviewPanel>` — already inline, already correct.
- `themeDraftCollection` and the local-first model.
- The fixed-positioned dashboard sidebar layout — that fix landed
  and works (verified htmlScrollHeight = 900 = winHeight).

### Delete / deprecate
- `<SitePreviewPanel>` (the iframe + postMessage publisher).
- `<ThemePreviewBridge>` (the tenant-side iframe receiver).
- The `?theme-preview=1` URL gate on the tenant layout.
- The buildAllowedOrigins / postMessage handshake / retry logic.

The tenant layout still emits the saved theme via `<style>` on
real visits — that's how the live site has always worked.

## Files to touch

### New
- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/inline-site-preview-panel.tsx`
  (or rename SitePreviewPanel and rip out the iframe).
  - Server component or client component that renders blocks
    inline.
  - Loads block data per `pageId` (use `pages.list` + `pages.get`
    or whatever the page-builder uses).
  - Wraps in `<div data-theme-preview style={{ ...themeVarsAsCssCustomProperties }}>`.
  - Toggles `.dark` class on the wrapper based on `mode`.

### Modified
- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/theme-editor.tsx`
  - Replace the `<SitePreviewPanel>` import + render with the new
    inline panel.
  - The `<PreviewTabs>` toggle still works — Live (now inline) /
    Components (unchanged scoped panel).

### Removed (or left in place but unused)
- `apps/web/app/s/[host]/_components/theme-preview-bridge.tsx`
- `apps/web/app/s/[host]/layout.tsx` — strip the
  `<ThemePreviewBridge>` mount + its `appUrl` prop. Leave the
  saved-theme `<style>` and font `<link>` emission as-is.

## Implementation hint — how the Page Editor renders blocks inline

Read these files first (1 hour of investigation, NOT spec-driven):

- `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/builder-context.tsx`
  — the canvas driver.
- `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/canvas.tsx`
  (if it exists) or wherever `pageBuilderDraftCollection.draft.blocks`
  gets rendered.
- `apps/web/app/(platform)/dashboard/pages/[pageId]/preview/_components/preview-canvas.tsx`
  — this might already be exactly what the theme editor needs:
  a self-contained block renderer that takes a draft snapshot and
  renders. Reuse this if possible.
- `packages/modules/src/index.ts` (or similar) for `MODULE_REGISTRY`.

Likely the cleanest implementation: **import and reuse**
`<PreviewCanvas>` (or whatever the page-builder preview component
is called), passing in the draft theme + a `pageId`. The preview
component already knows how to render blocks; we just need to
wrap it in a theme scope.

## Open questions for the next session

1. Is there a unified block-rendering component that's already
   shared between the live tenant site and the page-builder
   preview? If yes, lift it. If no, write one.
2. How does the page-builder preview handle the case where the
   page has no blocks yet? Probably an empty-state. The theme
   editor needs the same fallback (or fall through to the
   Components tab).
3. Theme variables emitted as inline `style={{ '--primary': … }}`
   on a wrapper — does this require any TypeScript juggling for
   custom properties? In Tailwind v4 / React 19 the type is
   `React.CSSProperties` with index signature; should just work.
4. The user might want to **also** preview a block they're
   currently editing in another tab. Cross-tab sync via the
   collection covers that, but the inline preview needs a way to
   say "preview this specific page". Page picker with default to
   `home` is fine.

## Verification plan for the next session

Once the inline preview is in place:

1. `pnpm typecheck` — 11/11 green.
2. `pnpm -F @modules-fm/tenant test` — 176 passing (no test
   change for this rewrite).
3. **Manual** in `pnpm dev`:
   - Open `/dashboard/theme`. Inline preview shows the demo
     tenant's home page rendered with current saved theme.
   - Edit `--primary` → preview updates IMMEDIATELY (no
     postMessage, just React re-render).
   - Toggle mode Light/Dark → preview updates immediately.
   - Save → reload → preview still shows the saved theme.
   - `/dashboard/pages/[pageId]` (page builder) shows the
     SAVED theme, not the unsaved draft (isolation rule
     unchanged — the local draft is still scoped to the theme
     page only).
4. **Playwright E2E**: write a new test that asserts the inline
   blocks in the dashboard's preview panel reflect a typed
   `--primary` value. Should be much simpler than the iframe
   test — just `getComputedStyle` on a block inside the wrapper.

## Branch + PR notes

Current state on origin:
- PR #43 (theme-editor/update-11-local-first-draft) has the
  iframe fix attempts — DON'T merge it. The architectural rewrite
  to inline rendering supersedes it.
- Open a new PR (`update_12_inline_preview` or similar) on a
  fresh branch off `theme-editor/update-09-sticky-dashboard-shell`
  (PR #42 — the sidebar fix is good and should merge).
- The new PR replaces SitePreviewPanel with the inline approach.
  PR #43 can either be closed (preferred — the fixes are no
  longer needed since the iframe is going away) or repurposed if
  parts of it (the local-first draft, the dirty banner, the Save/
  Publish action) are still wanted. **The local-first draft +
  dirty banner ARE still wanted** — those are independent of the
  preview mechanism. So:
  - Keep PR #43's commits for the local-first draft + Save/
    Publish + the `commitTheme` action rename.
  - Drop PR #43's commits for the iframe pushSnapshot
    stabilisation, the bridge's body-append fix, the
    `SHADCN_DEFAULTS`-layered comprehensive override, the
    `colorScheme` setter, the bridge ready retries — all the
    iframe-specific stuff.
  - Or simpler: cherry-pick the local-first parts onto a new
    branch and abandon the bridge code wholesale. Diff is small.

## What to NOT spend time on

- Don't try to make the iframe work again. The architecture is
  fundamentally fragile in this dev/HMR setup. Move on.
- Don't write a new postMessage protocol. Same reason.
- Don't argue about preview parity ("but the iframe shows the REAL
  rendered page!"). The blocks are deterministic given the theme;
  rendering them inline gives the same visual output as the live
  site. Save → "Open live" link still validates the saved state.

## Carry-forward gotchas (from this session, useful for next)

- `pnpm dev` HMR sometimes doesn't pick up layout.tsx changes;
  full restart (`pkill -f "next dev"; rm -rf apps/web/.next; pnpm
  dev`) is the workaround when in doubt.
- `getBoundingClientRect` on elements inside an `overflow-y-auto`
  container can extend `documentElement.scrollHeight` in Chrome —
  the only reliable way to lock document scroll is `position:
  fixed; inset: 0` on the dashboard wrapper. Done in this PR.
- `useSearchParams` in a client component triggers a CSR bailout
  in Next 15 — the `<ThemePreviewBridge>` mount in the tenant
  layout is wrapped in `<Suspense>` for this reason. If you keep
  any client component that reads search params on the tenant
  layout, keep the Suspense.
- TanStack DB collection: `useState + subscribeChanges`, not
  `useLiveQuery` (SSR throws). Always `await preload()` before
  first `.get()`. See `apps/web/collections/theme-draft.ts` and
  `apps/web/collections/page-builder-draft.ts`.
- The `themeDraftCollection` is intentionally scoped to
  `/dashboard/theme` only. Don't import it from the page builder
  or tenant routes — it would leak the unsaved draft into other
  workflows. The doc-string at the top of
  `apps/web/collections/theme-draft.ts` explains the three layers
  of isolation.
- `apps/web/.env.local` and worktree `.env.local` need both: the
  app loads `.env.local` from `apps/web/` first. If you set up a
  fresh worktree, `ln -sf ../../.env.local apps/web/.env.local`.

## Pre-flight for next session

```bash
supabase status || supabase start
ln -sf ../../../.env.local .env.local        # repo root in worktree
ln -sf ../../.env.local apps/web/.env.local  # apps/web for next build
ln -sf ../../.env.local apps/ui-smoke/.env.local
pnpm install --frozen-lockfile
pnpm typecheck                               # expect 11/11
pnpm -F @modules-fm/tenant test              # expect 176
pnpm db:seed
pnpm dev                                     # localhost:3000
```

Test user: `pat@modules.fm` / `Hello_123`.
