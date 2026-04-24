# update_02 — core data + serializer + tenant injection

## Goal

Land the foundation for the theme editor: a single source of truth
for the shadcn variables a tenant can override, a CSS serialiser
that understands both light and dark modes, a dedicated
`tenants.updateTheme` oRPC procedure, and the tenant-layout
`<style>` injection that actually renders overrides on
`/s/<host>/…`. No editor UI in this slice — the
`/dashboard/theme` page stays as the EmptyState placeholder.
Update_03 picks up the UI.

## Entry state

- Branch `theme-editor/update-02-core-foundation`, off
  `theme-editor/update-01-kickoff` (PR #30).
- `pnpm typecheck` baseline 11/11 green.
- `supabase status` running, `pnpm db:seed` seeded dev user +
  demo tenant + hero.

## What changed

- **`packages/tenant/src/theme.ts`** (new). Hardcoded
  `SHADCN_VAR_NAMES` union covering every `:root` / `.dark` var in
  [`packages/ui/src/styles/globals.css`](../../packages/ui/src/styles/globals.css)
  plus `--font-sans` / `--font-display` from
  [`tooling/tailwind-config/preset.css`](../../tooling/tailwind-config/preset.css).
  Exports `ShadcnVarName`, `themeUpdateInputSchema` (Zod),
  `SHADCN_DEFAULTS.{light,dark}`, `THEME_VAR_GROUPS`,
  `MODE_SHARED_VARS`, and `serializeThemeToCss` with four modes:
  `both-media` (default, production — light under `:root`, dark
  behind `@media (prefers-color-scheme:dark)`), `light-only`,
  `dark-only`, and `dark-as-root` (for the iframe preview in
  update_06). Value validator regex rejects `<`, `{`, `;`, `@`,
  backslashes, and `*` — the belt-and-braces defence alongside
  the Zod schema.
- **`packages/tenant/src/theme.test.ts`** (new). 126 tests. Covers
  the serialiser (all modes + edge cases + alphabetical ordering),
  the Zod schema (partial, unknown-var rejection, hostile-value
  rejection), the canonical JSON helper, plus drift assertions
  that read `globals.css` + `preset.css` at test time and
  compare every name + every light/dark default value.
- **`packages/tenant/vitest.config.ts`** (new). Minimal `node`
  env + `src/**/*.test.ts` glob.
- **`packages/tenant/package.json`** — added `./theme` subpath
  export, `zod` dep, `vitest` devDep, `test` script.
- **`turbo.json`** — added the `test` task so
  `pnpm -F @modules-fm/tenant test` plumbs through turbo cache.
- **`packages/db/src/schema/core.ts`** — replaced the old stub
  `TenantTheme` (`{ colors, font, logoAssetId, favicon }`, zero
  consumers) with the new partial `{ vars: { light?, dark? } }`
  shape mirroring shadcn's `registry:theme.cssVars`. Typed the
  inner map as `Partial<Record<string, string>>` so the schema
  file stays dep-minimal; the Zod schema in
  `@modules-fm/tenant/theme` is the narrow gate.
- **`packages/orpc/src/routers/tenants.ts`** —
  (a) removed the theme branch from the generic `updateTenantInput`
  (kept `update` as `notImplemented` — a later slice owns name /
  primaryDomain edits);
  (b) copied `listTenantHosts` + `bustTenantCaches` in from
  `tenantModules.ts` (fourth copy across routers — a shared
  helper is a deferred cross-router refactor; flagged in
  `update_01.md` follow-ups);
  (c) added `updateTheme` procedure — `tenantProcedure`-gated
  (membership check + tenant scope), validates via
  `themeUpdateInputSchema`, writes in one UPDATE, busts
  `host:<host>` + `tenant:<id>` caches.
- **`apps/web/app/s/[host]/layout.tsx`** — was a pass-through;
  now resolves the tenant via the shared `resolveTenant(host)`
  cache entry and inlines a `<style>` tag before children when
  the theme has overrides. Empty-theme tenants (seed default)
  emit nothing.
- **`tooling/scripts/verify-theme-injection.ts`** (new). Throwaway
  one-shot that sets / clears the demo tenant's theme via
  Drizzle. Documented inside the file; runs from
  `packages/db/` via `tsx`.

## Decisions made (as executed)

1. **`ShadcnVarName` source = hardcoded** string-literal union in
   `packages/tenant/src/theme.ts`, paired with test drift
   assertions. Confirmed in-session: 126 tests pass, including
   per-variable default-value checks for both `:root` and `.dark`
   blocks. Any future shadcn palette drift will fail the tests
   before the theme silently disagrees with primitives.
2. **Value regex** is narrow — `^[a-zA-Z0-9 ,.'"()#%/\-\s]+$` with
   a 160-char cap. Accepts `oklch(...)`, `rgb(...)`, hex,
   `calc(...)`, `rem`/`%` suffixes, and font stacks with quoted
   family names. Rejects `<`, `{`, `;`, `@`, backslash, `*` — any
   of which could break out of a declaration.
3. **`serializeThemeToCss` gets four modes**. `both-media` is the
   tenant-layout production path. The other three are for the
   live preview (update_06) — shipped early so update_06 doesn't
   need to reach into the serialiser again.
4. **Alphabetical output ordering**, not `SHADCN_VAR_NAMES`'s
   semantic order. Deterministic output makes hashes + cache keys
   match across runs.
5. **Dedicated `tenants.updateTheme` procedure**, not wiring
   `tenants.update`'s theme branch. Kept `update` as
   `notImplemented`. Matches the naming of `tenantModules.enable`
   and `pages.publish`.
6. **Wide JSONB type in the DB schema** (`Record<string, string>`)
   vs the narrow type on the Zod gate. Avoids pulling
   `@modules-fm/tenant/theme` into `@modules-fm/db` (would reverse
   the dep graph); the validator is the single ingress point so
   the DB never stores unknown names anyway.
7. **`bustTenantCaches` fourth copy**, not shared helper. The
   four routers duplicate ~25 lines; extracting deserves its own
   PR that touches all consumers, not a drive-by in this slice.
8. **`dangerouslySetInnerHTML`** over Next's inline style
   primitive. The value is server-computed from a controlled
   schema and re-filtered at serialisation time — no user-typed
   string ever reaches the DOM without two layers of validation.

## Runtime verification

Dev server start → direct DB write via
`tooling/scripts/verify-theme-injection.ts` → `curl`:

### State 1 — theme set

`demo.theme = { vars: { light: { primary: oklch(0.6 0.25 30),
radius: 1rem }, dark: { primary: oklch(0.3 0.15 30) } } }`

```bash
curl --resolve demo.localhost:3000:127.0.0.1 http://demo.localhost:3000/
```

Emits:

```html
<style>:root{--primary:oklch(0.6 0.25 30);--radius:1rem;}@media (prefers-color-scheme:dark){:root{--primary:oklch(0.3 0.15 30);}}</style>
```

Exactly the serialiser output — light under `:root`, dark behind
the media query. Vars alphabetical per block. ✓

### State 2 — platform isolation

`curl http://localhost:3000/dashboard/modules` — 0 matches for
`:root{` tenant override, 0 matches for the distinctive orange-red
oklch string. Platform chrome is untouched. ✓

`curl http://localhost:3000/` (marketing) — same, 0 matches. ✓

### State 3 — theme reset

Ran the verification script with `reset` → `demo.theme = {}`.
After cache-buster `curl`: 0 `<style>:root` matches. The tag
disappears entirely when there are no overrides. ✓

### Cache gotcha (for the scratchpad audience)

`unstable_cache` entries for `resolveTenant` persist in
`apps/web/.next/cache/` across dev restarts. The FIRST run of
the runtime verification served stale `theme: {}` even though
the DB had the override. Two fixes both work in-process:
(a) call the `updateTheme` oRPC procedure, which runs
`bustTenantCaches`, or (b) wipe `apps/web/.next/` and restart
`pnpm dev`. Bypassing the cache by writing straight to Drizzle
requires the explicit clear. Added as a note to
`verification-outstanding.md` so reviewers hit the same path.

## Open questions / blockers

None.

## State

complete — foundation shipped, typecheck 11/11 green,
`pnpm -F @modules-fm/tenant test` 126/126 green, runtime
injection verified, platform isolation verified.

## For the next session

Start update_03: the editor UI. Plan file section
"Editor UX at `/dashboard/theme`" owns the detail; the key
pieces:

- `/dashboard/theme/page.tsx` server-component loader calls
  `callerForTenant().tenants.get()` for the current theme and
  renders a `<ThemeEditor>` client component with the
  `initialTheme`.
- `ThemeEditor` holds `{ theme, activeMode: 'light' | 'dark' }`
  state. Debounced 500ms auto-save to the new
  `updateTheme` server action.
- `ThemeControlsPanel` renders `THEME_VAR_GROUPS` sections, one
  input row per variable, with per-var Reset. Placeholders =
  `SHADCN_DEFAULTS[activeMode][name]`. Radius shared across
  modes (writes to both).
- `ComponentsPreviewPanel` renders a handful of shadcn primitives
  wrapped in `<div data-theme-preview>` with scoped CSS from
  `serializeThemeToCss(theme, { scope: '[data-theme-preview]', mode: activeMode === 'dark' ? 'dark-as-root' : 'light-only' })`.
  Preview wraps in `.dark` when `activeMode === 'dark'`.
- Dirty-banner "Saving… / Saved / Failed" indicator pattern from
  the page builder.

Pre-flight: `rm -rf apps/web/.next` (cache gotcha above),
`supabase status || supabase start`, `pnpm typecheck`,
`pnpm -F @modules-fm/tenant test`, `pnpm db:seed`.

Branch: `git checkout -b theme-editor/update-03-editor-shell
theme-editor/update-02-core-foundation`.
