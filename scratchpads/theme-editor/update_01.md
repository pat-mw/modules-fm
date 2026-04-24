# update_01 — `theme-editor` workstream kickoff

## Goal

Ship the artist-facing theme editor at `/dashboard/theme`. Spun
out of `scratchpads/mvp-surfaces/` slice H because the scope grew
past a single PR: the editor now includes light + dark modes from
day one, a preset-paste importer (shadcn registry JSON + raw CSS),
a first-class Google Fonts picker with runtime loading, and an
embedded live-site iframe preview that reflects in-progress overrides
before save.

The design premise — carried from the slice-H brief — is that **the
theme IS the set of shadcn CSS variables**. Every key the artist
edits maps 1:1 to a variable defined in
[`packages/ui/src/styles/globals.css`](../../packages/ui/src/styles/globals.css).
No custom token layer. Partial overrides are the norm; unspecified
vars inherit shadcn defaults at render time. The DOM injection in
`apps/web/app/s/[host]/layout.tsx` is the canonical write path.
Dashboard chrome is never themed — injection only happens on
`/s/<host>/…` routes.

This update is a **workstream kickoff**, not a code change. Code
begins in `update_02.md`.

## Entry state

- Latest `main` commit: `988b2f6` (Merge #28 — domains DNS records
  verification + courtesy synthesis).
- `mvp-surfaces/` ran through update_09 (preview route). Slice plan
  row H was originally "Theme editor — colors + font + logo asset
  picker writing into `tenants.theme` JSONB." Scope grew; this
  workstream takes over.
- `tenants.theme` JSONB column already exists in
  [`packages/db/src/schema/core.ts`](../../packages/db/src/schema/core.ts),
  defaulting to `{}`. Current stub `TenantTheme` type
  (`{ colors, font, logoAssetId, favicon }`) has zero consumers —
  grep for `.theme` in `packages/` + `apps/` returns only the
  schema definition + docs. Safe to reshape.
- `tenants.update` in
  [`packages/orpc/src/routers/tenants.ts`](../../packages/orpc/src/routers/tenants.ts)
  is `notImplemented`. This workstream adds a dedicated
  `tenants.updateTheme` rather than wiring `update`'s theme branch.
- Shadcn stack is already canonical for v4: Tailwind `4.2.4`,
  `tw-animate-css` `1.4.0`, CSS-first `@import "tailwindcss"` +
  `@theme inline` + `@custom-variant dark`, `components.json` with
  multi-`registries` block, primitives using `radix-ui` barrel +
  `data-slot` + arbitrary-variant SVG sizing. No upgrade work.

## Slice plan

Ordered so each slice is independently mergeable and each slice has
something the user can verify. Branches are stacked per the
carry-forward "stack PRs, don't pile onto one" rule.

| # | Update | Lands | Entry demo |
|---|---|---|---|
| 01 | `update_01.md` *(this file)* | Workstream kickoff: slice plan, ground rules, entry state. No code. | — |
| 02 | `update_02.md` — **core data + serializer + tenant injection** | `packages/tenant/src/theme.ts` (var list, Zod, `serializeThemeToCss` with all 4 modes, `SHADCN_DEFAULTS.light` + `.dark`, `THEME_VAR_GROUPS`); vitest harness + drift-assertion tests against `globals.css`; `TenantTheme` reshape in `core.ts`; `tenants.updateTheme` oRPC procedure with `bustTenantCaches`; tenant layout emits `<style>` for both light + dark (media-query). `/dashboard/theme` stays the EmptyState placeholder — foundation only. | Direct DB write via psql → `curl` tenant URL → `<style>` block visible. No UI yet. |
| 03 | `update_03.md` — **editor shell + colour/radius controls (both modes)** | `ThemeEditor`, `ThemeControlsPanel`, mode switcher (`<Tabs>` light/dark), scoped `components-preview-panel.tsx` (secondary preview), server action `updateTheme`, 500ms-debounced auto-save, dirty banner. Colour + radius editing end-to-end. Radius shared across modes. | Artist edits colours in both modes via the UI → save debounces → `curl` confirms persisted `:root` + `@media` blocks. |
| 04 | `update_04.md` — **fonts (first-class Google Fonts)** | `packages/tenant/src/fonts.ts` (`CURATED_GOOGLE_FONTS`, `googleFontsHref`, `extractFontFamilies`, `parseFontFamily`); `<FontPickerCard>`; tenant layout emits `<link rel="stylesheet">` for the selected families; unit tests. | Artist picks Fraunces for sans → tenant site reloads with Fraunces rendering. |
| 05 | `update_05.md` — **preset paste importer** | `parseThemePreset` accepts shadcn `registry:theme` JSON + raw CSS blocks (both `light` and `dark`); `<PresetImportCard>` with diff preview / Apply / merge-or-replace toggle; warning surface for unknown keys, skipped values, discarded sections. Pulls in fonts if the paste includes them. | Artist copies a theme from [shadcn/create](https://ui.shadcn.com/create) or [tweakcn](https://tweakcn.com) → Apply → all controls populate → save. |
| 06 | `update_06.md` — **embedded live-site preview (iframe + bridge)** | `<SitePreviewPanel>` with iframe, page switcher (reuses `pages.list`), mode switcher; parent-side `postMessage` publisher (50ms debounce); tenant-side `<ThemePreviewBridge />` with query-param gate, origin allowlist, shape validation. Tabbed preview (Live site default / Components secondary). | Artist drags a colour slider → iframe updates within ~100ms, no save required. |
| 07 | `update_07.md` — **docs + scratchpad polish + verification sweep** | New `apps/docs/content/docs/theme.mdx`; short pointer from architecture.mdx; `verification-outstanding.md` entries per PR; final accessibility + i18n pass on editor labels; workstream handoff prompt. | — (documentation + close-out). |

## Dependencies between slices

```
02 (foundation)
  → 03 (editor shell)  ─┐
  → 04 (fonts)           ├─ in any order after 03
  → 05 (preset paste)   ─┘
  → 06 (live preview)
  → 07 (docs + close)
```

03 depends on 02 (needs the procedure + data model). 04 and 05 can
ship in either order after 03 lands. 06 depends on 03 for the
editor to publish `postMessage`s from. 07 is last because it
documents the completed shape.

## Non-negotiable architectural direction (carried forward)

These are invariants every slice in this workstream must respect:

- **There is no custom theme abstraction over shadcn.** The theme
  IS the set of shadcn CSS variables. Every key the artist edits
  maps 1:1 to a variable defined in
  [`globals.css`](../../packages/ui/src/styles/globals.css). No
  renaming, no "our own" colour tokens. shadcn is the primitive;
  the theme is the override set.
- **Partial overrides are the norm.** Tenant sets what they want;
  unspecified vars inherit the shadcn defaults from `globals.css`.
  Never require the artist to specify the full map.
- **The DOM injection is the canonical write path.** At tenant
  render time, the resolved theme serialises to a
  `:root { --foo: x }` block inside a `<style>` tag in
  [`apps/web/app/s/[host]/layout.tsx`](../../apps/web/app/s/[host]/layout.tsx).
  For dark mode: wrap the dark overrides in
  `@media (prefers-color-scheme: dark) { :root { … } }`. This
  makes dark mode automatic based on OS preference without
  requiring tenant sites to ship a toggle.
- **Dashboard chrome is NOT themed.** The platform dashboard keeps
  the shadcn defaults; theme injection only happens on tenant
  routes (`/s/<host>/…`). A rogue theme that sets `--background` to
  black must not affect `/dashboard`.

## Data-model shape (replaces the stub `TenantTheme`)

```ts
// packages/db/src/schema/core.ts (replacing the existing stub)
import type { ShadcnVarName } from '@modules-fm/tenant/theme';

type VarMap = Partial<Record<ShadcnVarName, string>>;

export type TenantTheme = {
  vars?: {
    light?: VarMap;
    dark?: VarMap;
  };
};
```

Keys in each `VarMap` match `globals.css`'s var names without the
leading `--`. Values are stored as the exact CSS string the
`<style>` injection emits (e.g. `"oklch(0.55 0.20 270)"`,
`"0.5rem"`, `'"Inter", sans-serif'`). Shape mirrors shadcn's own
`registry:theme.cssVars` so the preset importer in update_05 can
drop input straight in.

**Migration impact**: none. Existing rows all have `theme: {}`,
which reads as "no overrides" under the new shape (`vars` absent →
nothing to serialise). The change is purely TypeScript; no
Drizzle migration, no data migration. Flag explicitly in the
update_02 PR so reviewers don't hunt for a missing migration file.

**Breaking change**: the old `{ colors, font, logoAssetId, favicon }`
sub-shape disappears. Nothing consumes it today (verified by grep),
so nothing breaks. The `logoAssetId` / `favicon` use cases are
parked as a follow-up dependent on the asset-handling slice.

## Ground rules carried forward from `mvp-surfaces/`

Non-obvious decisions/gotchas that would otherwise be re-discovered:

- **`@modules-fm/orpc/caller-helpers`** for server actions. No new
  tenant-resolver copies (single-tenant convention from
  bootstrap/update_17 still holds).
- **`@modules-fm/tenant`** is server + client safe (no
  `server-only` guard on the root export; the new `/theme` and
  `/fonts` subpaths must stay that way — client components in the
  editor import from them).
- **`bustTenantCaches` pattern is duplicated** across
  `tenantModules.ts`, `admin.ts`, `pages.ts`. Adding a fourth copy
  in `tenants.ts` is the consistent move; extracting to a shared
  helper is a cross-router refactor that doesn't earn its keep in
  this workstream.
- **Workspace packages must be in `apps/web/next.config.ts`'s
  `transpilePackages`**. `@modules-fm/tenant` already is, so adding
  subpath exports needs no config change. Any new `@modules-fm/*`
  package would.
- **Test infrastructure doesn't exist yet** in `packages/tenant/`
  or `packages/ui/`. update_02 lands vitest + the first harness;
  subsequent slices extend the same pattern.
- **Stack PRs, don't pile onto one.** Each update in this
  workstream opens its own PR against its parent branch. Only the
  final merge lands on `main`.
- **HMR-induced redirects during long sessions** (seen in
  update_09): if a `window.location.assign(...)` navigation
  inexplicably routes to `/dashboard/domains`, it's a Turbopack
  HMR artefact, not a logic bug. Restart `pnpm dev` if it bites.
- **Match runtimes when verifying.** Use `pnpm dev` (Next App
  Router) — not a Vite smoke app — for any runtime verification.

## Environment reminders (dev)

- Seeded dev user: `TEST_USER_EMAIL` / `TEST_USER_PASSWORD` in
  repo-root `.env.local`. Created via UI signup; not owner of the
  demo tenant (reference memory note).
- Tenant URLs on `*.localhost:3000` (e.g. `demo.localhost:3000`)
  resolve via `parseHost` + canonicalisation. The iframe preview
  in update_06 will use this shape.
- `pnpm db:seed` is idempotent; re-run after Supabase restarts.
- Pre-flight for every session:
  `supabase status || supabase start`, `pnpm install
  --frozen-lockfile`, `pnpm typecheck` (expect 11/11),
  `pnpm modules:check-mount-paths && pnpm modules:check-vercel-json`.

## Pre-committed design decisions (skip re-litigating)

The plan file for this workstream recorded these; per-slice work
should treat them as settled:

1. **`ShadcnVarName` source** = **hardcoded string-literal union**
   in `packages/tenant/src/theme.ts`, paired with a vitest
   drift-assertion that parses `globals.css`. No codegen.
2. **Injection mechanism** = `<style dangerouslySetInnerHTML>` in
   the layout RSC. Value is server-computed and already escaped
   at the value level by the Zod regex; no XSS surface.
3. **Colour input** = plain `<input type="text">` accepting raw
   CSS (oklch / hex / rgb). Native `<input type="color">` is
   sRGB-hex only. OKLCH picker is a polish follow-up.
4. **Dedicated `tenants.updateTheme`** procedure, not wiring
   `tenants.update`'s theme branch. Matches the naming of
   `tenantModules.enable` / `pages.publish`.
5. **Save UX** = auto-save on blur, debounced 500ms, with a
   dirty-banner "Saving… / Saved" indicator. No manual Save
   button; theme edits are trivially reversible via Reset.
6. **Fonts** = shared across light/dark modes; written to both
   `vars.light.font-{sans,display}` and the dark twins at once.
   Google Fonts CDN `<link>` at runtime (not `next/font`, which
   requires static imports).
7. **Dark-mode activation** = `@media (prefers-color-scheme: dark)`
   for v1. Class-based `.dark { … }` toggle on tenant sites is a
   follow-up.
8. **Live preview** = embedded iframe with `postMessage` bridge.
   In-progress overrides propagate before save. Page switcher +
   mode switcher in the right panel.

## Flagged follow-ups (not this workstream)

- **Class-based dark-mode toggle** on tenant sites. v1 is
  preference-based; a future tenant-chrome slice can layer a
  `.dark`-class toggle without reshaping storage.
- **Logo + favicon asset picker.** Gated on the asset-handling
  slice.
- **OKLCH colour picker component.** Polish over v1's text input.
- **Build-time Google Fonts optimisation.** Once the curated list
  stabilises, generate `next/font/google` imports at build time
  for it; free-form fonts keep the runtime CDN path.
- **Curated preset gallery.** Pre-bundle popular shadcn-compatible
  themes as one-click buttons above the paste box (same Apply
  path). Polish over the paste-box v1.
- **Typography scale.** Font sizes / line heights beyond
  `font-sans` and `font-display`.
- **`bustTenantCaches` extraction.** Once four routers duplicate
  it, it's a shared helper (cross-router refactor, not this
  workstream).

## What changed this update

- `scratchpads/theme-editor/update_01.md` — this file. New
  workstream directory created.
- `scratchpads/mvp-surfaces/update_01.md` — row H in the slice plan
  table updated with a pointer to this workstream.

## Decisions made

- **New workstream over a slice.** 7 discrete PRs' worth of scope;
  `mvp-surfaces/` slices are single-PR-shaped.
- **`scratchpads/theme-editor/`** matches the naming convention
  already set by `scratchpads/mvp-surfaces/`, `scratchpads/domain-dns-records/`,
  `scratchpads/custom-domains/`, etc. (feature/session, not date).
- **Back-reference from `mvp-surfaces/update_01.md`, not a
  separate archive step.** `mvp-surfaces/` is still open; row H
  just redirects.

## Open questions / blockers

None at kickoff. Slice-specific questions land with their own
updates.

## State

complete — workstream stood up.

## For the next session

Start update_02: the core data + serializer + tenant injection.
Read this kickoff, then jump to the "Data-model shape" +
"Non-negotiable architectural direction" sections above for the
load-bearing constraints. The plan file at
`~/.claude/plans/mode-feature-buzzing-pony.md` has the per-slice
detail (sections are tagged with which `update_NN.md` owns them).

Pre-flight: `supabase status || supabase start` →
`pnpm install --frozen-lockfile` → `pnpm typecheck` (expect 11/11
green) → `pnpm modules:check-mount-paths && pnpm
modules:check-vercel-json` → `pnpm db:seed`.

Branch: `git checkout -b theme-editor/update-02-core-foundation
main`.

No other scratchpads in this workstream yet.
