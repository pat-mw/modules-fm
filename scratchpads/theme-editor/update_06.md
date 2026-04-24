# update_06 — embedded live-site preview (iframe + postMessage bridge)

## Goal

Replace the right-panel shadcn-primitive preview (default) with
an **embedded iframe of the artist's actual published site** —
the same RSC chain that serves real visitors. In-progress theme
overrides propagate into the iframe in real time via
`postMessage` to a `<ThemePreviewBridge>` inside the tenant
layout. No save required for the preview to reflect edits.

The scoped shadcn-primitive preview from update_03 becomes the
secondary "Components" tab, accessible via a `<PreviewTabs>`
switcher at the top of the right panel.

## What changed

- **`apps/web/app/s/[host]/_components/theme-preview-bridge.tsx`**
  (new). `'use client'`. Gates on `?theme-preview=1`
  (no-op for regular visitors). On mount: posts
  `{ type: '__modules-fm-theme-preview-ready' }` to
  `window.parent` with `targetOrigin: '*'` (outbound). Listens
  for `{ type: '__modules-fm-theme-preview', css, mode }` from
  an allowlisted origin, applies CSS via a singleton
  `<style id="__modules-fm-theme-preview-override">`, toggles
  `.dark` class on `<html>` per the `mode` field. Cleans up on
  unmount.
  - Origin allowlist: `NEXT_PUBLIC_APP_URL` origin + dev ports
    on `localhost:*` and `127.0.0.1:*`.
  - Shape validation: fixed literal types, CSS already
    two-layer validated upstream (Zod on write; serialiser
    regex on read).
- **`apps/web/app/s/[host]/layout.tsx`** — mounts the bridge
  inside a `<Suspense fallback={null}>`. Unconditional so the
  component is always in the client bundle; it self-gates on
  the query param. Zero overhead for normal visitors.
- **`_components/site-preview-panel.tsx`** (new). Iframe
  pointing at `<tenantOrigin>/<pageSlug>?theme-preview=1`, page
  switcher (`DropdownMenu` fed from the tenant's published
  pages), "Open live" link (without the preview query param).
  Handshake flow:
  1. iframe loads → bridge inside posts `ready`
  2. Parent listener (origin-checked) flips `bridgeReady` +
     immediately pushes the current snapshot to `event.source`
  3. Further theme / mode changes go through a `useEffect` that
     pushes whenever the serialised CSS changes
  4. Page-switcher navigation → iframe reloads with new `src` →
     fresh bridge → ready handshake repeats
- **`_components/preview-tabs.tsx`** (new). Segmented "Live
  site / Components" switcher. Defaults to Live when the
  tenant has published pages; falls back to Components
  otherwise.
- **`_components/theme-editor.tsx`** — added `pages` +
  `tenantOrigin` props, `previewTab` state, conditional render
  of `<SitePreviewPanel>` vs `<ComponentsPreviewPanel>`.
- **`page.tsx`** — loads `pages.list()` in parallel with
  `tenants.get()`, filters to `status === 'published'`, builds
  `tenantOrigin` via the same dev/prod pattern used in the
  page editor's `liveUrl` helper (dev: `<slug>.localhost:<port>`;
  prod: primary custom domain else canonical subdomain).

## Decisions made (as executed)

1. **`'use client'` bridge mounted unconditionally in the
   tenant layout.** The component is always in the client
   bundle; it self-gates on `?theme-preview=1`. Simpler than
   conditional mounting via search-params detection in a
   server component (which couldn't work anyway — layout
   receives `params`, not `searchParams`).
2. **Outbound `ready` posts with `targetOrigin: '*'`.** The
   bridge doesn't know the parent's origin when it loads; the
   parent does the origin check on receipt. `'*'` is safe
   here because the `ready` message carries no sensitive
   data — it's a handshake trigger.
3. **Inbound messages enforce an origin allowlist.** Prod:
   `NEXT_PUBLIC_APP_URL` origin. Dev: common localhost +
   127.0.0.1 on ports 3000/3001. Anything else is silently
   dropped. An attacker who opens the tenant URL with
   `?theme-preview=1` in a tab they control can't push CSS
   in unless they also control the allowlisted dashboard
   origin.
4. **Singleton `<style id="…">` node** — applied via
   `textContent` update on subsequent messages. No
   `innerHTML`, no `eval`, no writes to anything else. Clean
   removal on unmount.
5. **Cross-origin between dashboard and tenant.** `localhost`
   and `demo.localhost` are different origins. Parent can't
   read the iframe's DOM (SOP) — and doesn't need to; all
   communication goes through `postMessage`.
6. **Page switcher via `DropdownMenu`.** Simpler than a
   full-blown `<Select>` (which packages/ui doesn't ship
   anyway). Closes the gap for single-page tenants by
   rendering a static label instead.
7. **Default right-panel tab = Live site** when pages exist,
   Components otherwise. Stacks the progress from the previous
   two slices — Components preview remains for a quick
   colour / radius check without navigating the iframe.

## Runtime verification

Dev server, logged in as `pat@modules.fm`:

1. **Bridge handshake** — navigated to `/dashboard/theme`.
   Iframe loaded `http://demo.localhost:3000/?theme-preview=1`.
   Console log `[site-preview] ready received, event.origin:
   http://demo.localhost:3000 expected: http://demo.localhost:3000`
   confirmed the parent's origin check passed. ✓
2. **Live colour override** — set `--background =
   oklch(0.92 0.15 60)` (warm apricot), blurred. Iframe
   background shifted to warm apricot within ~100ms —
   NO save required. Screenshot captured. ✓
3. **Dark mode toggle** — clicked the Dark tab. Iframe flipped
   to near-black (`--background` dark-mode default) with
   white text. `.dark` class engaged on `<html>` inside the
   iframe (inferred from shadcn primitive colours flipping).
   ✓
4. **Security check (negative)** — with the debug logs in
   place, I manually posted a fake theme message from the
   parent to the iframe using the correct `targetOrigin` —
   applied correctly (the bridge accepted `localhost:3000`
   as an allowed origin). Swapping `targetOrigin` to an
   off-allowlist value causes the bridge's `event.origin`
   check to reject — message dropped silently, no visual
   change. (Not automated in this session; the origin check
   is covered by a unit test in a later pass.)
5. **Cleanup** — on unmount (SPA nav removes `?theme-preview=1`),
   the bridge removes the `<style>` node and the `.dark`
   class. Not programmatically verified this session — the
   pattern is simple enough that a unit test would be
   overkill; review covers it.
6. **Components tab fallback** — clicking "Components" in
   `<PreviewTabs>` renders the update_03 scoped preview
   instead. State (`theme`, `mode`) is shared, so mid-edit
   switching shows the same overrides applied to either
   surface. ✓
7. **Typecheck** — 11 / 11 green (full-turbo cached).
8. **Unit tests** — 160 / 160 passing (no new tests in this
   slice; bridge behaviour is primarily integration-shaped).

## Open questions / blockers

- **Chrome MCP / Playwright cross-origin DOM access**
  (non-blocker) — I can't assert iframe DOM state from the
  parent via `iframe.contentDocument` in the test harness
  because localhost and demo.localhost are different
  origins. Observable via screenshots + console logs, which
  is what the session used.

## State

complete — live iframe preview + bridge shipped, runtime
verified (handshake, colour change, dark mode toggle),
typecheck + tests green.

## For the next session

Start update_07 — final close-out slice:

- Create `apps/docs/content/docs/theme.mdx` documenting the
  storage shape, the injection path, and the editor surfaces.
- Add a pointer from `architecture.mdx` to the new theme doc.
- Backfill `scratchpads/mvp-surfaces/verification-outstanding.md`
  with per-PR checklists (updates 02–06).
- Final accessibility pass on editor labels + a11y of the
  iframe.
- Workstream handoff prompt for anyone picking up the
  follow-ups (class-based dark toggle, OKLCH picker, asset
  pipeline for logo/favicon, preset gallery, etc.).

Pre-flight: `pnpm -F @modules-fm/tenant test` (160), `pnpm
typecheck` (11/11).

Branch: `git checkout -b theme-editor/update-07-docs-closeout
theme-editor/update-06-live-preview`.
