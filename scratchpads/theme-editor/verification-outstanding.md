# Verification outstanding — theme-editor PRs

Per-PR smoke checklists for the theme-editor workstream (PRs #30 –
#36). File-level checks (`pnpm typecheck`, `pnpm -F
@modules-fm/tenant test`, `pnpm modules:check-mount-paths`,
`pnpm modules:check-vercel-json`) have already run in-session on
the branch that opened each PR. Everything in the runtime sections
below needs a human at a local machine before merging.

---

## Shared pre-flight

```bash
# from repo root
supabase status || supabase start            # Docker must be running
pnpm install --frozen-lockfile               # idempotent
pnpm typecheck                               # expect 11/11 green
pnpm -F @modules-fm/tenant test              # expect 160 passing (from update_05 onward)
pnpm db:seed                                 # dev user + demo tenant + hero
pnpm dev                                     # apps/web on :3000
```

**Gotcha**: Next's `unstable_cache` persists across dev restarts in
`apps/web/.next/cache/`. If you write to `tenants.theme` directly
via `tooling/scripts/verify-theme-injection.ts` and the tenant site
still shows the old value, `rm -rf apps/web/.next` and restart
`pnpm dev`. The oRPC `tenants.updateTheme` procedure busts caches
automatically, so UI-driven edits don't hit this.

---

## PR #30 — update_01: workstream kickoff

Branch: `theme-editor/update-01-kickoff` → `main`.

Docs-only change (scratchpad + a pointer line in
`mvp-surfaces/update_01.md`). No runtime verification required.

- [ ] Read `scratchpads/theme-editor/update_01.md` — confirm the
      slice plan + ground rules still reflect the shipped
      implementation across #31 – #36.

---

## PR #31 — update_02: core foundation (serializer + updateTheme + tenant layout)

Branch: `theme-editor/update-02-core-foundation` → #30.

File-level checks in-session:

- [x] `pnpm typecheck` 11/11 green.
- [x] `pnpm -F @modules-fm/tenant test` — 126 passing.
- [x] `pnpm modules:check-mount-paths` + `check-vercel-json` green.

Runtime checks (pre-merge):

1. `cd packages/db && pnpm exec tsx --env-file-if-exists=../../.env.local ../../tooling/scripts/verify-theme-injection.ts set`
2. `rm -rf apps/web/.next && pnpm dev` (avoid stale `unstable_cache`).
3. `curl --resolve demo.localhost:3000:127.0.0.1 http://demo.localhost:3000/`
   — response must contain `<style>:root{--primary:oklch(0.6 0.25 30);--radius:1rem;}@media (prefers-color-scheme:dark){:root{--primary:oklch(0.3 0.15 30);}}</style>`.
4. Platform isolation: `curl http://localhost:3000/dashboard/modules`
   — zero matches for `:root{` tenant override.
5. Reset: `… verify-theme-injection.ts reset` → after cache wipe,
   `curl` no longer emits a `<style>:root` block.

---

## PR #32 — update_03: editor shell + colour/radius controls

Branch: `theme-editor/update-03-editor-shell` → #31.

File-level checks in-session:

- [x] `pnpm typecheck` 11/11 green.
- [x] `pnpm -F @modules-fm/tenant test` — 126 passing (unchanged).

Runtime checks (pre-merge):

1. Login as `pat@modules.fm` → `/dashboard/theme`. Editor renders
   with mode switcher, grouped Surface / Actions / Data viz /
   Sidebar / Radius sections, scoped shadcn-primitive preview.
2. Edit `--primary` in Light to `oklch(0.55 0.25 260)`. Blur.
   Preview primary button colour shifts within ~50ms. After 500ms
   debounce, `curl demo.localhost:3000/` shows the new primary
   in `:root`.
3. Toggle Dark. Preview panel background flips to near-black.
   Set a different dark `--primary`. `curl` shows both modes in
   separate blocks.
4. Set `--radius` to `1.25rem` in Light. Toggle Dark — the
   radius input value also shows `1.25rem` (shared-var write).
   `curl` confirms the radius in both `:root` and the `@media`
   block.
5. Reset per-mode var (click Reset in dark mode) — only that
   mode's entry drops.

---

## PR #33 — update_04: fonts (first-class Google Fonts)

Branch: `theme-editor/update-04-fonts` → #32.

File-level checks in-session:

- [x] `pnpm typecheck` 11/11 green.
- [x] `pnpm -F @modules-fm/tenant test` — 144 passing (+18 fonts tests).

Runtime checks (pre-merge):

1. `/dashboard/theme` Fonts card shows two "Default" triggers.
2. Pick Fraunces for Sans. Within ~1s, the preview body text
   renders in Fraunces. `<head>` has
   `<link id="__modules-fm-theme-fonts-preview" href="https://fonts.googleapis.com/css2?family=Fraunces:wght@…">`.
3. Pick Bricolage Grotesque for Display **after** the first save
   debounce completes (fast consecutive picks are a documented
   UX nit — see update_04 scratchpad). `<link>` URL is now a
   single consolidated request covering both families.
4. `curl demo.localhost:3000/` returns:
   - a single Google Fonts `<link>` with both families
   - `--font-sans` + `--font-display` in `:root` and in the
     `@media (prefers-color-scheme:dark)` block (shared across
     modes by design)
5. Custom… mode: open the Sans row → Custom → type
   `"Brand Sans", ui-sans-serif, system-ui, sans-serif`.
   Back button reverts to the picker; Reset clears.

---

## PR #34 — update_05: preset paste importer

Branch: `theme-editor/update-05-preset-import` → #33.

File-level checks in-session:

- [x] `pnpm typecheck` 11/11 green.
- [x] `pnpm -F @modules-fm/tenant test` — 160 passing (+17 preset-parser tests).

Runtime checks (pre-merge):

1. Open the "Import a preset" card. Paste a shadcn registry JSON
   from [shadcn/create](https://ui.shadcn.com/create) or
   [tweakcn](https://tweakcn.com) containing both `light` and
   `dark` plus a `font-sans`.
2. Diff panel shows "Light: N variables · N new · Dark: M
   variables · M new" with the first 8 old→new rows highlighted.
3. Click Apply. Controls populate across both modes. `curl`
   confirms every pasted variable in the appropriate `:root` /
   `@media` block, alphabetical. Fonts land in the Google Fonts
   `<link>`.
4. Paste a CSS block with `--not-a-real-var: red` — warning panel
   lists the unknown key; the valid vars still apply.
5. Paste a hostile fragment like
   `--bad-value: something;}html{display:none` — the lazy `}`
   regex contains it; the content after the first `}` never
   reaches the decl parser. No visual side effect.
6. Toggle "Replace existing overrides" → Apply drops non-pasted
   overrides; leave unchecked (default) for merge semantics.
7. Paste garbage (`lol`, `{`, empty) — friendly error, no
   network call.

---

## PR #35 — update_06: embedded live-site preview (iframe + bridge)

Branch: `theme-editor/update-06-live-preview` → #34.

File-level checks in-session:

- [x] `pnpm typecheck` 11/11 green.
- [x] `pnpm -F @modules-fm/tenant test` — 160 passing (unchanged;
      bridge is integration-shaped).

Runtime checks (pre-merge):

1. `/dashboard/theme` right panel loads the demo tenant home
   inside an iframe (URL ends in `?theme-preview=1`).
2. Edit `--background` to an obvious colour (e.g. `oklch(0.92 0.15 60)`).
   Blur. Iframe updates within ~100ms, BEFORE the 500ms
   auto-save completes.
3. Toggle Dark. Iframe flips to the dark-mode shadcn defaults
   (near-black bg + white text). The tenant's `<html>` gets the
   `.dark` class.
4. Open the Components tab. Falls back to the scoped
   shadcn-primitive preview from update_03.
5. Open a fresh incognito tab to `http://demo.localhost:3000/`
   (no query param) — no preview overrides apply; bridge is a
   complete no-op for regular visitors.
6. After debounce, `curl demo.localhost:3000/` shows the
   persisted overrides (no query param needed; the
   persisted theme renders via the normal `<style>` injection).

---

## PR #36 — update_07: docs + verification sweep + workstream close

Branch: `theme-editor/update-07-docs-closeout` → #35.

Docs / scratchpad only. No runtime changes.

- [ ] `pnpm -F docs dev` (port 3001) → `http://localhost:3001/docs/theme`
      renders the new page.
- [ ] `architecture.mdx` Theme section references
      `[Theme](/docs/theme)` correctly.
- [ ] `scratchpads/mvp-surfaces/update_01.md` row H points at the
      theme-editor workstream (landed in update_01 of this
      workstream).

---

## After all PRs merge

Move this whole file to `scratchpads/theme-editor/archive-verification.md`
or delete it; the workstream is then closed.
