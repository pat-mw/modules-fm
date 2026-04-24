# Plan — `theme-editor` workstream (formerly mvp-surfaces slice H)

**Workstream directory**: `scratchpads/theme-editor/` (new — mirrors
the `scratchpads/mvp-surfaces/` and `scratchpads/custom-domains/`
patterns already in the repo).
**Kickoff update**: `scratchpads/theme-editor/update_01.md` (this
kickoff, no code).
**First code update**: `scratchpads/theme-editor/update_02.md`.
**Branch naming**: `theme-editor/update-NN-<slice-slug>` off `main`
for update_02; subsequent updates stack off the prior branch
(`gh pr create --base <prev>`) per the carry-forward "stack PRs,
don't pile onto one" rule.
**Back-reference from `mvp-surfaces/`**: add a one-line note to
[mvp-surfaces/update_01.md](scratchpads/mvp-surfaces/update_01.md)'s
slice plan table (row H) saying "spun out to
`scratchpads/theme-editor/` — too big for a single slice."

## Why a new workstream, not a slice

The original mvp-surfaces slice H was scoped to "colour vars + font
CSS string + logo picker deferred." What's in this plan now:

- Full shadcn CSS-var override surface (colours, radius, sidebar,
  charts) — both light AND dark from day one.
- Preset-paste importer accepting shadcn `registry:theme` JSON and
  raw CSS blocks.
- First-class Google Fonts picker with runtime loading.
- Embedded live-site preview (iframe + `postMessage` bridge) with
  page switcher and real-time override before save.
- New `packages/tenant/src/theme.ts` + `fonts.ts` modules, a new
  `updateTheme` oRPC procedure, a new tenant-side preview bridge
  client component, and a vitest harness (the first test
  infrastructure in `packages/tenant/`).

That's ~8 discrete landable PRs by the "stack, don't pile" rule.
`mvp-surfaces/` slices are single-PR-shaped; forcing this into
update_10.md would make an un-reviewable megacommit.

## Workstream structure (8 updates)

Each row is one `update_NN.md` + one PR. Ordered so every slice is
independently mergeable and every slice has something the user can
verify:

| # | Update | Lands | Entry demo |
|---|---|---|---|
| 01 | `update_01.md` | Workstream kickoff: slice plan, ground rules, entry state. No code. | — |
| 02 | `update_02.md — core data + serializer + tenant injection` | New `packages/tenant/src/theme.ts` (var list, Zod, `serializeThemeToCss` with all 4 modes, `SHADCN_DEFAULTS.light` + `.dark`, `THEME_VAR_GROUPS`); vitest harness + drift-assertion tests; `TenantTheme` reshape in `core.ts`; `tenants.updateTheme` oRPC procedure with `bustTenantCaches`; tenant layout emits `<style>` for both light + dark (media-query). `/dashboard/theme` stays the EmptyState placeholder this slice — foundation only. | Direct DB write via psql → `curl` tenant URL → `<style>` block visible. No UI yet. |
| 03 | `update_03.md — editor shell + colour/radius controls (both modes)` | `ThemeEditor`, `ThemeControlsPanel`, mode switcher (`<Tabs>` light/dark), scoped `components-preview-panel.tsx` (secondary preview), server action `updateTheme`, 500ms-debounced auto-save, dirty banner. Colour + radius editing end-to-end. Radius shared across modes. | Artist edits colours in both modes via the UI → save debounces → `curl` confirms persisted `:root` + `@media` blocks. |
| 04 | `update_04.md — fonts (first-class Google Fonts)` | `packages/tenant/src/fonts.ts` (`CURATED_GOOGLE_FONTS`, `googleFontsHref`, `extractFontFamilies`, `parseFontFamily`); `<FontPickerCard>`; tenant layout emits `<link rel="stylesheet">` for the selected families; unit tests. | Artist picks Fraunces for sans → tenant site reloads with Fraunces rendering. |
| 05 | `update_05.md — preset paste importer` | `parseThemePreset` accepts shadcn `registry:theme` JSON + raw CSS blocks (both `light` and `dark`); `<PresetImportCard>` with diff-preview / Apply / merge-or-replace toggle; warning surface for unknown keys, skipped values, discarded sections. Pulls in fonts if the paste includes them. | Artist copies a theme from [shadcn/create](https://ui.shadcn.com/create) or [tweakcn](https://tweakcn.com) → Apply → all controls populate → save. |
| 06 | `update_06.md — embedded live-site preview (iframe + bridge)` | `<SitePreviewPanel>` with iframe, page switcher (reuses `pages.list`), mode switcher; parent-side `postMessage` publisher (50ms debounce); tenant-side `<ThemePreviewBridge />` with query-param gate, origin allowlist, shape validation. Tabbed preview (Live site default / Components secondary). | Artist drags a colour slider → iframe updates within ~100ms, no save required. |
| 07 | `update_07.md — docs + scratchpad polish + verification sweep` | New [apps/docs/content/docs/theme.mdx](apps/docs/content/docs/theme.mdx); short pointer sentence from architecture.mdx; `verification-outstanding.md` entries per PR; final accessibility + i18n pass on editor labels; ensure the handoff prompt for the next workstream is clean. | — (documentation + close-out). |

Carry-forward ground rules are captured once in `update_01.md` so
slices 02–07 read short.

## Dependencies between slices

```
02 (foundation)
  → 03 (editor shell) ─┐
  → 04 (fonts)          ├─ in any order after 03
  → 05 (preset paste)  ─┘
  → 06 (live preview)
  → 07 (docs + close)
```

03 depends on 02 (needs the procedure + data model). 04 and 05
can ship in either order after 03 lands. 06 depends on 03 for the
editor to publish `postMessage`s from. 07 is last because it
documents the completed shape.

## For the original mvp-surfaces slice plan

Update
[scratchpads/mvp-surfaces/update_01.md](scratchpads/mvp-surfaces/update_01.md)'s
slice-plan table row H from its current "one slice" description to:

> **H** | **Theme editor** | Spun out to `scratchpads/theme-editor/` —
> the scope grew to include preset paste import, Google Fonts
> picker, dark mode from day one, and an embedded live-site preview
> iframe. See `theme-editor/update_01.md` for the 7-update slice
> plan. | MVP "What's next" item |

No other mvp-surfaces updates need editing; the pointer is enough.

---

The rest of this plan is the **per-slice design**. Sections are
tagged with the update(s) that own them so the kickoff
`update_01.md` in the new workstream can link directly.

## Context

Every mvp slice through G has landed. `/dashboard/theme` is still the
`EmptyState` placeholder at
[page.tsx](apps/web/app/(platform)/dashboard/(shell)/theme/page.tsx).
`tenants.theme` (JSONB) exists on the DB row with an unused stub type
`{ colors, font, logoAssetId, favicon }` and no code actively reads
it. Artists can build pages, but can't change how their site looks.

The slice delivers a theme editor that lets an artist override **any
shadcn CSS variable** defined in
[globals.css](packages/ui/src/styles/globals.css) on a per-tenant
basis, for **both light and dark mode**. Overrides are stored as a
partial map in `tenants.theme` and injected into the DOM at tenant
render time via a `<style>` tag in the tenant layout. Unspecified
variables inherit the shadcn defaults.

**Non-negotiable architectural direction** (from the user, carried
into this plan):

- The theme **is** the set of shadcn CSS variables — no custom token
  layer, no renaming. shadcn is the primitive; the theme is the
  override set.
- **Partial overrides are normal.** Never require the artist to
  round-trip the full map.
- **DOM injection at tenant render is the canonical write path.**
  Store as JSONB → serialise → `<style>…:root{…}</style>` in the
  tenant layout, ahead of children.
- **Dashboard chrome stays platform-themed.** Theme injection happens
  only inside `apps/web/app/s/[host]/…`, not under `(platform)`.

Light + dark modes both ship in this slice. Logo/favicon upload and
the full typography scale stay as flagged follow-ups.

**Dark-mode activation strategy**: the injected `<style>` contains
both a `:root { … light vars … }` block (always active) and a
`@media (prefers-color-scheme: dark) { :root { … dark vars … } }`
block. This makes dark mode automatic based on the visitor's OS
preference without requiring the tenant site to ship a toggle. When
a future slice adds an explicit light/dark toggle on tenant sites,
the serializer can additionally emit a `.dark { … }` rule without
breaking the existing auto-preference behaviour (purely additive).

## Decisions (pre-committed — carried through)

1. **`ShadcnVarName` source** → **option 1: hardcoded string-literal
   union** in a new `packages/tenant/src/theme.ts`, paired with a
   vitest unit test that reads
   [globals.css](packages/ui/src/styles/globals.css) and asserts every
   listed name appears verbatim. Codegen would be overkill; a loose
   regex gives up type safety for no gain.
2. **Injection mechanism** → `<style dangerouslySetInnerHTML>` in the
   layout RSC. It's the canonical Next pattern for a one-shot,
   tenant-computed style block; no hydration cost; overrides the
   `globals.css` cascade because it lands inside the `:root` selector.
   Next's server-component inline `<style>` would also work but adds
   no safety (the content is server-computed and already escaped at
   the value level by the Zod regex).
3. **Colour input** → plain `<input type="text">` accepting raw CSS
   (oklch / hex / rgb — whatever the artist types). Native
   `<input type="color">` is sRGB-hex only and lossy against oklch.
   A lightweight OKLCH picker is a polish follow-up; v1 ships with
   text input + live preview, which is enough to prove the end-to-end
   override path.
4. **Dedicated `tenants.updateTheme` procedure** (not wiring
   `tenants.update`'s theme branch). `update` is a generic stub
   covering name / primaryDomain / theme; shipping the theme branch
   alone would leave the rest half-wired. Follow the precedent of
   [tenantModules.enable](packages/orpc/src/routers/tenantModules.ts:111) —
   a focused, named procedure that owns its surface.
5. **Save UX** → auto-save on blur, debounced 500ms. Dirty banner is
   visible while a save is queued (so if the artist clicks away the
   pending debounce is obvious). On success → "Saved" toast /
   indicator. Mirrors the spirit of
   [DirtyBanner](apps/web/app/(platform)/dashboard/pages/[pageId]/_components/dirty-banner.tsx)
   without its manual-Save ergonomics (theme edits are per-field and
   don't need a commit dance).
6. **"Paste a preset" importer** → accept both the shadcn **registry
   theme JSON** format (the canonical one — `$schema`, `type:
   "registry:theme"`, `cssVars.light` / `cssVars.dark` with var-name
   keys) and a plain **CSS block** (`:root { --foo: …; }` + optional
   `.dark { … }` / `@media (prefers-color-scheme: dark) { :root {…} }`).
   This is the format emitted by
   [shadcn/create](https://ui.shadcn.com/create), [tweakcn](https://tweakcn.com),
   [shadcndesign](https://www.shadcndesign.com/theme-generator),
   [shadcn studio](https://shadcnstudio.com/theme-generator), and
   [ui.jln.dev](https://ui.jln.dev) — the entire 10k+ theme
   ecosystem. Both light and dark sections land in `tenants.theme`
   with a single Apply click.
7. **Dark-mode activation** → `@media (prefers-color-scheme: dark)`
   (honour OS preference) for v1. Tenant sites don't need to ship a
   toggle for dark vars to take effect. A future slice can layer
   class-based switching (`.dark { … }`) on top without reshaping
   storage.

## Stack version check (no upgrade required)

Verified before planning — we're already on the canonical latest
shadcn/ui + Tailwind v4 shape, so the paste-a-preset format from
[shadcn/create](https://ui.shadcn.com/create) and third-party
generators drops in cleanly without any upgrade work:

| Piece | Installed | Canonical? |
|---|---|---|
| `tailwindcss` | 4.2.4 (pnpm-lock) | ✅ v4 |
| `tw-animate-css` | 1.4.0 | ✅ v4 replacement for `tailwindcss-animate` |
| `globals.css` syntax | `@import "tailwindcss"` + `@theme inline` + `@custom-variant dark` | ✅ v4 CSS-first |
| [`packages/ui/components.json`](packages/ui/components.json) | `style: new-york`, `baseColor: neutral`, `cssVariables: true`, empty `tailwind.config`, multi-`registries` block | ✅ 2026 shape |
| Shadcn var set in [globals.css](packages/ui/src/styles/globals.css) | Full surface + sidebar-\* + chart-1..5 + `--radius: 0.625rem` | ✅ matches current defaults |
| Button primitive in [button.tsx](packages/ui/src/components/button.tsx) | `radix-ui` barrel, `focus-visible:ring-[3px]`, `aria-invalid:*`, arbitrary-variant SVG sizing | ✅ v4 |

Upshot: the plan assumes v4 throughout. No `tailwindcss-animate` →
`tw-animate-css` migration, no `@tailwind base;` → `@import "tailwindcss"`
rewrite, no `components.json` reshape. Paste-preset compatibility with
`cssVars.light` / `cssVars.dark` registry JSON and v4 `:root { --foo:
oklch(...) }` CSS blocks works out of the box.

## Data model — owned by update_02

Replace `TenantTheme` in
[core.ts:55](packages/db/src/schema/core.ts:55):

```ts
// packages/db/src/schema/core.ts
import type { ShadcnVarName } from '@modules-fm/tenant/theme';

type VarMap = Partial<Record<ShadcnVarName, string>>;

export type TenantTheme = {
  /**
   * Partial map of shadcn CSS variables → raw CSS strings, split by
   * colour scheme. Keys inside each map match globals.css's vars
   * without the leading `--`. Unspecified keys inherit the shadcn
   * defaults at render time. Both `light` and `dark` are optional —
   * a tenant that only customises light mode gets the shadcn dark
   * defaults for free, and vice versa.
   *
   * Shape mirrors shadcn's own `registry:theme.cssVars` so the
   * preset importer can drop input straight in.
   */
  vars?: {
    light?: VarMap;
    dark?: VarMap;
  };
};
```

**Migration impact**: none. Existing rows all have `theme: {}`, which
reads as "no overrides" under the new shape (`vars` absent → nothing
to serialise). The change is purely TypeScript; no Drizzle migration,
no data migration. Flag explicitly in the PR description so reviewers
don't hunt for a missing migration file.

**Breaking change**: the old `{ colors, font, logoAssetId, favicon }`
sub-shape disappears. Nothing consumes it today (grep for `.theme`
in `packages/` and `apps/` returns only the schema definition + docs),
so nothing breaks. Note it in the scratchpad.

## `packages/tenant/src/theme.ts` — owned by update_02 (+ preset parser added in update_05)

New file, new subpath export in
[packages/tenant/package.json](packages/tenant/package.json):

```jsonc
"./theme": "./src/theme.ts"
```

Contents of `packages/tenant/src/theme.ts`:

- `export const SHADCN_VAR_NAMES = [...] as const` — hardcoded array
  listing every var in
  [globals.css](packages/ui/src/styles/globals.css):
  `background`, `foreground`, `card`, `card-foreground`, `popover`,
  `popover-foreground`, `primary`, `primary-foreground`, `secondary`,
  `secondary-foreground`, `muted`, `muted-foreground`, `accent`,
  `accent-foreground`, `destructive`, `destructive-foreground`,
  `border`, `input`, `ring`, `chart-1`..`chart-5`, `sidebar`,
  `sidebar-foreground`, `sidebar-primary`,
  `sidebar-primary-foreground`, `sidebar-accent`,
  `sidebar-accent-foreground`, `sidebar-border`, `sidebar-ring`,
  `radius`. Plus the two fonts from
  [preset.css](tooling/tailwind-config/preset.css): `font-sans`,
  `font-display`.
- `export type ShadcnVarName = (typeof SHADCN_VAR_NAMES)[number]`.
- `export const THEME_VAR_GROUPS` — `{ label, vars: ShadcnVarName[] }[]`
  grouping vars for the editor UI (Surface / Actions / Data viz /
  Sidebar / Radius / Fonts).
- `export const themeZodSchema` — `z.object({ vars: z.record(…, …).optional() })`
  where the key-name side uses `z.enum([...SHADCN_VAR_NAMES])` and
  the value side is a lightweight regex (`z.string().max(120).regex(/^[a-zA-Z0-9 ,.'"()%\-\/]+$/)`
  — rules out `<`, `{`, `;` so injected values can't break out of
  the declaration). Partial Zod `.optional()` on both sides.
- `export function serializeThemeToCss(theme, opts?): string` —
  signature:
  ```ts
  serializeThemeToCss(
    theme: TenantTheme | null | undefined,
    opts?: {
      scope?: string;            // default ':root'
      mode?:
        | 'both-media'           // default: light under :root, dark behind @media
        | 'light-only'           // only vars.light
        | 'dark-only'            // only vars.dark
        | 'dark-as-root';        // emits vars.dark under :root (preview-only)
    },
  ): string
  ```
  Default (`'both-media'`) emits:
  1. `{scope}{--foo:bar;…}` — the `vars.light` map, keys sorted
     alphabetically. Empty if no light overrides.
  2. `@media (prefers-color-scheme: dark){{scope}{--foo:bar;…}}` —
     the `vars.dark` map. Empty if no dark overrides.
  `'light-only'` / `'dark-only'` / `'dark-as-root'` are used by
  the iframe-postMessage live-preview path so the currently-edited
  mode renders unconditionally inside the preview without the user
  having to flip their OS preference. Production tenant rendering
  always uses `'both-media'`. Returns `''` if nothing to emit.
  Values failing the regex filter are dropped (defensive — same
  reason as before).
- `export const SHADCN_DEFAULTS: { light: Record<ShadcnVarName, string>; dark: Record<ShadcnVarName, string> }` —
  the defaults from
  [globals.css](packages/ui/src/styles/globals.css)'s `:root` and
  `.dark` blocks. Used by the editor to show "current/default"
  placeholders per mode. The drift-assertion test verifies both
  halves against the CSS file.
- `export function parseThemePreset(raw: string): ParseResult` —
  accepts the two public shadcn formats and returns
  `{ ok: true, vars: { light?: VarMap; dark?: VarMap }, warnings: string[] }`
  or `{ ok: false, error: string }`. Detection order:
  1. `try JSON.parse` → if it has `cssVars` (registry shape), take
     `cssVars.light` and `cssVars.dark`. Also accept the bare
     `{ light: {...}, dark: {...} }` shape for tolerance with
     third-party tools.
  2. Else treat as CSS: regex-extract `:root\s*\{([^}]*)\}` for light
     and either `.dark\s*\{([^}]*)\}` or
     `@media\s*\([^)]*prefers-color-scheme:\s*dark[^)]*\)\s*\{\s*:root\s*\{([^}]*)\}` for dark. Parse `--name: value;` declarations
     in each match.
  3. Normalise keys: strip leading `--`, lowercase, drop unknown keys
     (push each to `warnings`).
  4. Validate every value through the same regex the Zod schema
     uses; drop-and-warn on failures. Cap total keys at
     `SHADCN_VAR_NAMES.length * 2` so a pathological paste can't
     blow memory.
  5. If only one scheme is present in the paste, the other key on
     the return object is omitted (undefined) — the editor
     preserves the tenant's existing overrides for that mode.
  Pure-function, no Next.js or DOM imports, client-safe.

**Dependencies**: adds `zod` as a dep of
[packages/tenant/package.json](packages/tenant/package.json) (it's
already a workspace dep transitively but the subpath needs its own
direct import).

**Client safety**: the new subpath does NOT import
`@modules-fm/db` or `next/*` — pure types + a string serialiser + a
Zod schema. Safe to import from both server and client code (editor
uses it on the client for live preview; layout uses it on the
server). This matches the existing `@modules-fm/tenant/host` edge-safe
export.

## Injection in tenant layout — owned by update_02 (+ fonts `<link>` added in update_04, + `<ThemePreviewBridge />` added in update_06)

Replace [layout.tsx](apps/web/app/s/[host]/layout.tsx) with:

```tsx
import type { ReactNode } from 'react';
import { resolveTenant } from '@modules-fm/tenant';
import { serializeThemeToCss } from '@modules-fm/tenant/theme';

export default async function TenantSiteLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ host: string }>;
}) {
  const { host } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  // Emits both `:root { ...light... }` and
  // `@media (prefers-color-scheme: dark) { :root { ...dark... } }`.
  // Empty string if neither map has overrides.
  const css = tenant ? serializeThemeToCss(tenant.theme) : '';
  return (
    <>
      {css ? (
        <style dangerouslySetInnerHTML={{ __html: css }} />
      ) : null}
      {children}
    </>
  );
}
```

`resolveTenant` already returns the full tenant row (spreads
`...tenant` in
[loadTenantContextByHost](packages/db/src/queries/tenants.ts:74)),
so `theme` is already reachable — no threading required. The layout
call rides on the same `unstable_cache` entry the child page uses;
cost is effectively zero.

**Why in the layout and not the page**: the `<style>` needs to
precede `{children}` so the cascade applies to everything rendered
beneath. Page-level injection would still work but requires
repeating the call in every tenant route (current `[[…slug]]/page`
plus any future module-owned routes under `/s/[host]/(modules)/…`).
Layout-level is the DRY answer.

**Platform isolation check**: the `(platform)` route group has its
own layout tree under `apps/web/app/(platform)/…` and never mounts
this `[host]` layout, so the `<style>` cannot leak into
`/dashboard/*`. Verify by `curl` in the runtime test below.

## Editor UX at `/dashboard/theme` — owned by update_03 (shell + controls), update_04 (fonts card), update_05 (preset card), update_06 (site preview panel)

Replace
[page.tsx](apps/web/app/(platform)/dashboard/(shell)/theme/page.tsx)
with a server component that loads the current theme via
`callerForTenant().tenants.get()`, then renders a client component
`<ThemeEditor initialTheme={…} />`.

New files in
`apps/web/app/(platform)/dashboard/(shell)/theme/`:

- `page.tsx` (rewrite) — server RSC loader. Calls
  `callerForTenant()`, resolves: (1) the current tenant via
  `tenants.get()` for theme + slug, (2) published pages via
  `pages.list()` for the preview picker (filtered to `status ===
  'published'`). Builds `tenantHost = slug + '.' + NEXT_PUBLIC_ROOT_DOMAIN`
  with a dev fallback on `.localhost:3000`. Passes `{ initialTheme,
  pages, tenantHost }` to `<ThemeEditor>`.
- `_actions.ts` — server action `updateTheme({ vars })` → calls
  `callerForTenant().tenants.updateTheme({ vars })` → returns
  `UpdateThemeResult = { ok: true; theme: TenantTheme } | { ok: false; error: string }`.
  `revalidatePath('/dashboard/theme')` on success. (Cache invalidation
  for tenant sites happens inside the oRPC procedure via
  `bustTenantCaches`; the server action only needs the dashboard
  revalidation.)
- `_components/theme-editor.tsx` (client) — top-level editor.
  Holds three pieces of state:
  - `theme: TenantTheme` — the in-progress `{ vars: { light?, dark? } }`.
  - `activeMode: 'light' | 'dark'` — shared between the controls
    panel (which mode is being edited) and the preview panel (which
    mode the iframe is showing). Single source of truth, toggled
    via a segmented-control at the top.
  - `activePageSlug: string` — which of the tenant's published
    pages the iframe is showing. Default `'home'`.
  Layout (three rows):
  - Top: `<PresetImportCard>` + `<FontPickerCard>` (both modal /
    collapsible cards).
  - Middle: global mode + page switcher controls (shared between
    left and right panels).
  - Main: `grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]` —
    `<ThemeControlsPanel mode={activeMode} />` on the left (forms
    take a moderate width; preview gets slightly more so site
    content reads naturally), `<SitePreviewPanel mode={activeMode}
    pageSlug={activePageSlug} />` on the right.
  Holds a debounced-save effect keyed on a stable hash of the full
  `theme`:
  - On any light, dark, or font change → mark `isDirty`; schedule
    500ms timeout to hit the server action; cancel prior timeout.
  - In parallel (no debounce) → push the latest theme to the
    preview iframe via `postMessage`. Live preview updates
    instantly; save happens in the background.
  - On save success → `isDirty = false`, flash "Saved" indicator.
  - On save error → show inline error banner.
  Single save round-trip writes both modes together — the artist
  doesn't have to think about "which mode is persisted".
  Uses
  [THEME_VAR_GROUPS](packages/tenant/src/theme.ts)
  to drive section rendering.
- `_components/preset-import-card.tsx` (client) — paste-a-theme
  surface. Collapsible card with:
  - Short intro copy: "Paste a theme from shadcn/create, tweakcn,
    or any other shadcn-compatible generator. Accepts the JSON
    registry format or a CSS `:root { … }` block."
  - A `<Textarea>` where the artist pastes the preset.
  - "Preview" button → runs `parseThemePreset(raw)` from
    `@modules-fm/tenant/theme` on the client → on success, shows a
    diff-style list of "N variables will be updated" with per-var
    old → new rows (old = current editor value or default, new =
    parsed value). Any warnings render as a yellow inline banner
    ("Dark-mode section was ignored — only light mode is supported
    in this release"; "Unknown variable `foo` was skipped"; etc.).
  - "Apply" button → replaces the editor's in-memory `vars` with
    the parsed set (preserves any var the paste didn't mention —
    the artist can layer a preset on top of their manual tweaks if
    they want; a secondary "Replace entirely" checkbox toggles
    merge vs replace). Apply triggers the same debounced save path
    as manual edits — one server round-trip, not one per var.
  - "Clear" button → wipes the textarea.
  Parsing runs entirely client-side (pure function, no network).
- `_components/theme-controls-panel.tsx` (client) — grouped variable
  rows, driven by `THEME_VAR_GROUPS`. Each row: `<label>--<var-name></label>` ·
  value input · "Reset" button (clears the override for the current
  `activeMode`). Controls:
  - Colour vars (`background`, `foreground`, `card`, etc. —
    determined by list membership in `COLOUR_VARS`): `<input type="text">`
    with the current value, placeholder = default from
    `SHADCN_DEFAULTS[activeMode]` (so dark-mode editing shows the
    dark shadcn defaults as placeholders), onBlur → commit local
    state → parent hook schedules save. The text writes to
    `theme.vars[activeMode][varName]`.
  - `radius`: number input (step 0.125), suffix label `rem`.
    Value stored as `"{n}rem"`. **Radius is shared across modes** —
    edits write to both `light` and `dark` in the same transaction
    (matches shadcn's conventions; a different radius per mode is
    not a real-world use case).
  - Fonts: see dedicated Fonts section below — fonts are also shared
    across modes and live in their own UI card, not the
    scheme-specific grid.
- `_components/site-preview-panel.tsx` (client) — **primary
  preview: an embedded iframe of the artist's actual published
  site**, matching the UX pattern set by the page builder's preview
  route. The panel contains:
  1. **Page switcher** — `<Select>` populated from a server-loaded
     list of the tenant's pages (reuse `pages.list` via a server
     action in this page's `_actions.ts`; filter to `status ===
     'published'`). Same shape as the preview-page picker landed in
     update_09's top bar. Default = `home`.
  2. **Mode switcher** — Light / Dark segmented control. Controls
     which scheme the iframe renders AND which scheme the controls
     panel on the left is editing (linked state).
  3. **`<iframe>`** — `src="http://<tenantHost>/<selectedSlug>?theme-preview=1"`.
     `tenantHost` built from `tenant.slug + '.' + NEXT_PUBLIC_ROOT_DOMAIN`
     (mirrors the "Open live" link helper already in
     `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/top-bar.tsx`).
     Sandboxed with `sandbox="allow-same-origin allow-scripts"` (same
     origin within `.modules.fm` / `.localhost`, needs scripts so
     Next's hydration runs).
  4. **Real-time theme injection via `postMessage`** — the panel
     subscribes to the editor's in-progress `theme` + `activeMode`;
     on change, it debounces by 50ms then posts
     ```ts
     iframe.contentWindow.postMessage(
       { type: '__modules-fm-theme-preview', css: serialized, mode: activeMode },
       tenantOrigin,
     );
     ```
     where `serialized` is `serializeThemeToCss(theme, { scope: ':root', mode: activeMode === 'dark' ? 'dark-as-root' : 'light-only' })`.
     The third option tells the serializer to inline the dark vars
     under `:root` (not `@media`) so the preview always shows the
     currently-edited mode without requiring the user to flip their
     OS preference. The parent never reads the iframe's DOM (MDN's
     no-cross-origin-DOM rule) — it only sends messages.
  5. **Iframe-ready handshake** — the iframe posts
     `{ type: '__modules-fm-theme-preview-ready' }` once mounted so
     the parent knows when to start sending. Until then, queued
     changes accumulate into the latest snapshot.

  When the artist changes `activeMode` to Dark, the iframe
  additionally receives a message toggling `documentElement.classList.toggle('dark', true)`
  (via the same bridge — see below). This matches shadcn's
  dark-mode convention so any component-level `.dark:foo` styles
  activate.

  **Before save**, the iframe reflects in-progress overrides
  instantly. **After save** (debounced 500ms), the same overrides
  are now persisted; the next time the iframe is hard-reloaded
  (e.g. page-switcher navigates to a new slug) it pulls the saved
  theme directly from the DB and the postMessage overrides simply
  re-apply as a no-op layer on top.

- `_components/components-preview-panel.tsx` (client, secondary
  tab) — the scoped shadcn-primitive preview from earlier drafts
  of this plan, kept as a secondary surface for quick colour
  validation without navigating to a specific page. Uses
  `serializeThemeToCss(theme, { scope: '[data-theme-preview]' })`.
  The right panel is a `<Tabs>` with "Live site" (default) and
  "Components" as the two options.

- **Tenant-side bridge**:
  `apps/web/app/s/[host]/_components/theme-preview-bridge.tsx` —
  client component, `'use client'`. Behaviour:
  1. Only mounts when `useSearchParams().get('theme-preview') === '1'`.
     Every normal visitor is unaffected.
  2. On mount: posts `{ type: '__modules-fm-theme-preview-ready' }`
     to `window.parent` (via `top`-level postMessage, origin `'*'`
     since this is the opt-in outbound handshake from us to us).
  3. Listens for inbound messages. **Origin allowlist**: only
     accepts messages whose `event.origin` ends with
     `.${NEXT_PUBLIC_ROOT_DOMAIN}` (prod) or equals
     `http://localhost:3000` / `http://127.0.0.1:3000` (dev).
     Rejects everything else silently. This is the same-origin
     protection Next's own RSC/server-action framework uses —
     without it, any page that embeds the tenant as an iframe
     could push arbitrary CSS.
  4. On receiving `{ type: '__modules-fm-theme-preview', css, mode }`:
     ensures a singleton
     `<style id="__modules-fm-theme-preview-override">` exists in
     `document.head`; sets its `textContent = css`; toggles
     `document.documentElement.classList` for `.dark` per the
     `mode` field.
  5. Gracefully unmounts: removes the `<style>` tag + `.dark`
     class on unmount (e.g. if the query param is removed via
     SPA nav).
  The bridge lives in the tenant layout because it needs
  document-level DOM access and the layout is the one place every
  tenant route shares. Mounted unconditionally but no-ops when the
  query param isn't present — zero overhead for real visitors
  beyond a tiny bundle addition.
  Tenant layout change: render
  `<ThemePreviewBridge />` inside the same fragment as the
  `<style>` and `<link>` tags. Pure additive; no effect on the
  public `curl` path.

### Fonts

Fonts are first-class, matching the scope of shadcn/create,
tweakcn, shadcn studio, and the shadcn registry theme format.
They are:

- **Shared across light/dark modes** — the same `font-sans` and
  `font-display` values apply to both `vars.light` and `vars.dark`.
  The font picker writes to both in one action. (A per-mode font
  is not a real-world design need; this matches every mainstream
  generator.)
- **Powered by Google Fonts** — the vast majority of shadcn themes
  in the wild reference Google Fonts families (Inter, Geist, JetBrains
  Mono, DM Sans, Space Grotesk, IBM Plex Sans, Plus Jakarta Sans,
  Manrope, Fraunces, Playfair Display, Outfit, Work Sans, Lora,
  Poppins, Montserrat, Source Sans 3, Nunito, Raleway, Oswald,
  Merriweather, Bricolage Grotesque, Figtree, Onest, Geist Mono,
  Roboto, Noto Sans — ~25-30 curated).
- **Actually rendered** — the tenant layout loads the selected
  families at runtime via a `<link href="https://fonts.googleapis.com/css2?…"
  rel="stylesheet">` tag emitted alongside the theme `<style>`.
  Without this step the font CSS variable changes but the browser
  has no font file to use.

**Why Google Fonts CDN and not `next/font/google`**: `next/font`
requires a static import at build time with the font name literal.
The artist needs to pick an arbitrary font at runtime, which that
API explicitly does not support. The CDN link tag is what
shadcn/create and every theme generator in the ecosystem use for
live preview; we mirror that. Tradeoff: small FOUT + a CDN
request. Acceptable for MVP; a future slice can add a curated-list
→ `next/font` build-time optimisation path if the FOUT shows up in
real use.

**New file `packages/tenant/src/fonts.ts`**:
- `export const CURATED_GOOGLE_FONTS = [...] as const` — curated
  list of Google Fonts families (see list above) with `label`,
  `family`, `category` ('sans-serif' | 'serif' | 'monospace' |
  'display'), and `stack` (the full CSS font-family string
  including fallbacks).
- `export function parseFontFamily(css: string): { primary: string | null }` —
  pull the first quoted name out of a CSS `font-family` value. Used
  to decide which Google Font family to request.
- `export function googleFontsHref(families: string[]): string | null` —
  build a single consolidated `https://fonts.googleapis.com/css2?family=…`
  URL for a list of family names (max ~5 to keep the URL short and
  the request fast). Handles weight suffixes
  (`:wght@400;500;600;700`). Returns `null` if `families` is
  empty. Pure function; no fetch.
- `export function extractFontFamilies(theme: TenantTheme): string[]` —
  walk `theme.vars.light.font-sans`, `theme.vars.light.font-display`,
  and their dark twins, dedupe, filter out stack-only values (where
  the first name is generic like `sans-serif`), return the primary
  names. Used by the tenant layout to decide what to load.

**Tenant layout update** (
[apps/web/app/s/[host]/layout.tsx](apps/web/app/s/[host]/layout.tsx)
) now emits the font link AND always mounts the preview bridge:

```tsx
const css = tenant ? serializeThemeToCss(tenant.theme) : '';
const fontsHref = tenant
  ? googleFontsHref(extractFontFamilies(tenant.theme))
  : null;
return (
  <>
    {fontsHref ? <link rel="stylesheet" href={fontsHref} /> : null}
    {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
    <ThemePreviewBridge />
    {children}
  </>
);
```

`<ThemePreviewBridge />` is a `'use client'` component that is a
no-op for visitors without `?theme-preview=1`. The JS cost is one
small bundle addition; there's no render-path effect on normal
visitors.

**Dashboard preview page also emits the link**: the theme editor
page uses the same `googleFontsHref` helper (via a client-side
effect that injects/updates a `<link>` on font changes) so the
preview panel reflects the selected font in real time, without
waiting for save.

**New editor component**
`_components/font-picker-card.tsx` (client): dedicated card with
two rows (Sans and Display). Each row:
- `<Combobox>` (shadcn) populated from `CURATED_GOOGLE_FONTS`,
  grouped by category. Selecting a family writes the full
  `stack` string to both `vars.light.font-{sans|display}` and
  `vars.dark.font-{sans|display}`.
- "Custom…" option switches to a text input for free-form family
  strings (fallback for power users with brand fonts).
- Reset clears both light and dark entries.

**Preset import handles fonts**: `parseThemePreset` already reads
all var names from `cssVars.light` / `cssVars.dark`, including
`font-sans` / `font-display`; after import, the editor picks up
the new font values and the dashboard preview's `<link>` effect
fetches the family immediately.
- `_components/dirty-banner.tsx` (client) — minimal "Saving…" /
  "Saved" / "Failed" pill. Triggered from the editor's debounce
  state. Not the full page-builder dirty banner with "Discard";
  theme edits are trivially reversible via "Reset".

## Server path — `tenants.updateTheme` — owned by update_02

In [tenants.ts](packages/orpc/src/routers/tenants.ts):

- Remove / deprecate the existing `theme: z.record(…)` key from
  `updateTenantInput`. Keep `update` as `notImplemented` (it covers
  name/primaryDomain; not this slice's job). No change to `update`'s
  wiring.
- Add `updateTheme`:
  ```ts
  updateTheme: tenantProcedure
    .input(themeZodSchema)  // from @modules-fm/tenant/theme
    .handler(async ({ context, input }) => {
      await context.db
        .update(tenants)
        .set({ theme: { vars: input.vars ?? {} }, updatedAt: new Date() })
        .where(eq(tenants.id, context.tenant.id));
      await bustTenantCaches(context.db, context.tenant);
      return { theme: { vars: input.vars ?? {} } };
    }),
  ```
- Copy the local `listTenantHosts` / `bustTenantCaches` helpers from
  [tenantModules.ts:36-60](packages/orpc/src/routers/tenantModules.ts:36)
  into
  [tenants.ts](packages/orpc/src/routers/tenants.ts). These are
  already duplicated across three routers (tenantModules, admin,
  pages); adding a fourth copy is the consistent move. Extracting
  to a shared helper is a separate, cross-router refactor and
  doesn't earn its keep in this slice.
- `tenantProcedure` already runs the membership check
  ([procedures.ts:116-129](packages/orpc/src/procedures.ts)) so
  every caller is guaranteed to own the tenant they're editing.

## Tests (unit) — harness in update_02; each slice adds its own

Add vitest to the monorepo for `packages/tenant`. This package has no
existing tests (none in `packages/ui` either), so this slice stands
the pattern up:

- Add `vitest` + `@vitest/coverage-v8` as devDeps to
  `packages/tenant/package.json`.
- Add `"test": "vitest run"` script.
- Add `packages/tenant/vitest.config.ts` (minimal).
- Add `packages/tenant/src/theme.test.ts`:
  1. `serializeThemeToCss(undefined)` → `''`.
  2. `serializeThemeToCss({})` → `''`.
  3. `serializeThemeToCss({ vars: {} })` → `''`.
  4. `serializeThemeToCss({ vars: { primary: 'oklch(0.55 0.2 270)' } })`
     → `':root{--primary:oklch(0.55 0.2 270);}'`.
  5. Multiple keys serialise in stable alphabetical order.
  6. Scoped variant → `'[data-theme-preview]{--primary:…;}'`.
  7. Values failing the regex are dropped, not injected.
  8. `themeZodSchema` rejects unknown var names, accepts partials,
     rejects values with `<`, `{`, `;`.
  9. **Drift assertion**: every name in `SHADCN_VAR_NAMES` appears
     in `packages/ui/src/styles/globals.css` (read via `fs.readFileSync`,
     path via `new URL('../../../ui/src/styles/globals.css', import.meta.url)`),
     AND the light-mode default values in `SHADCN_DEFAULTS` match
     what the CSS file declares. The second half catches silent
     rebalances of the shadcn neutral palette.
  10. **`parseThemePreset` — shadcn registry JSON**: happy-path parse
      of a fixture matching
      `{ "$schema": "…", "type": "registry:theme",
      "cssVars": { "light": { "primary": "oklch(…)", … },
      "dark": {…} } }` returns the `light` vars only, with a warning
      about the ignored dark section.
  11. **`parseThemePreset` — bare `{ light, dark }` JSON**: tolerance
      test; third-party tools emit the inner shape without the
      registry wrapper.
  12. **`parseThemePreset` — CSS block**: `:root { --primary: oklch(…);
      --radius: 0.5rem; } .dark { --primary: …; }` → returns the
      `:root` vars only, discards the `.dark` block with a warning.
  13. **`parseThemePreset` — unknown keys**: input contains
      `--not-a-shadcn-var: red` → dropped with a warning, other
      valid keys preserved.
  14. **`parseThemePreset` — hostile values**: input contains
      `--primary: url(javascript:alert(1))` or values with `<`, `{`,
      `;` inside — rejected by the same validator used on the Zod
      side. Defensive test; the server Zod check is the real gate.
  15. **`parseThemePreset` — garbage input**: `parseThemePreset('')`,
      `parseThemePreset('lol')`, `parseThemePreset('{')` all return
      `{ ok: false, error: … }` without throwing.
  16. **Serializer — `both-media` (default)**: a theme with both
      `light` and `dark` maps emits `:root {…}@media (prefers-color-scheme: dark){:root{…}}`.
  17. **Serializer — `dark-as-root`**: emits `vars.dark` under
      `:root` with no media query, for iframe preview consumption.
  18. **Serializer — `light-only` / `dark-only`**: emits only the
      requested scheme; useful for tests + preview modes.
  19. **Fonts — `parseFontFamily`**: `parseFontFamily('"Inter", sans-serif')`
      → `{ primary: 'Inter' }`; generic-only values → `{ primary: null }`.
  20. **Fonts — `googleFontsHref`**: dedupes families, produces a
      single well-formed `https://fonts.googleapis.com/css2?…`
      URL with weight axes, `null` for empty input.
  21. **Fonts — `extractFontFamilies`**: walks both `light` and
      `dark` maps across `font-sans` + `font-display`, dedupes,
      filters generic-only values.

Wire `packages/tenant` into the repo's turbo pipeline for `test` so
`pnpm test -F @modules-fm/tenant` works.

## Docs — owned by update_07

Create [theme.mdx](apps/docs/content/docs/theme.mdx) — a short new
page (not folded into architecture.mdx; this earns its own page):

- One-sentence premise: "A tenant theme is a partial map over
  shadcn's CSS variables, injected into the DOM at tenant render
  time."
- Where the shadcn vars live.
- Storage shape (`{ vars?: Partial<Record<ShadcnVarName, string>> }`).
- Rendering path (layout RSC calls `resolveTenant` →
  `serializeThemeToCss` → `<style>`).
- Platform isolation rule (no injection on `(platform)` routes).
- Flagged follow-ups (dark mode, logo/favicon, fonts pipeline,
  presets).

Update `apps/docs/content/docs/architecture.mdx` in the "Theme"
section (if one exists) to link out to the new page; else add a
short pointer sentence in the artist-facing dashboard section.

## Files to modify / create (across the workstream)

**Create:**
- `packages/tenant/src/theme.ts` — var list, Zod schema, serializer (with light-only / dark-only / dark-as-root modes), defaults (light + dark), groups, **`parseThemePreset`** (both schemes).
- `packages/tenant/src/theme.test.ts` — unit tests + drift assertion + preset-parser coverage.
- `packages/tenant/src/fonts.ts` — curated Google Fonts list, `parseFontFamily`, `googleFontsHref`, `extractFontFamilies`.
- `packages/tenant/src/fonts.test.ts` — Google Fonts helpers.
- `packages/tenant/vitest.config.ts`.
- `apps/web/app/(platform)/dashboard/(shell)/theme/_actions.ts` — server action.
- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/theme-editor.tsx`.
- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/theme-controls-panel.tsx`.
- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/site-preview-panel.tsx` — iframe + page switcher + postMessage bridge (parent side).
- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/components-preview-panel.tsx` — scoped shadcn-primitive preview (secondary tab).
- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/preset-import-card.tsx` — paste-a-preset UI.
- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/font-picker-card.tsx` — Google Fonts combobox + free-form input.
- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/dirty-banner.tsx` (or co-locate in editor).
- `apps/web/app/s/[host]/_components/theme-preview-bridge.tsx` — client component, listens for `postMessage` from dashboard, applies CSS overrides + `.dark` class. Only active when `?theme-preview=1`.
- `apps/docs/content/docs/theme.mdx`.
- `scratchpads/mvp-surfaces/update_10.md` — session log.

**Modify:**
- [packages/tenant/package.json](packages/tenant/package.json) — add `./theme` subpath export, add `zod` + vitest devDeps, add `test` script.
- [packages/db/src/schema/core.ts:55](packages/db/src/schema/core.ts:55) — replace `TenantTheme` type.
- [packages/orpc/src/routers/tenants.ts](packages/orpc/src/routers/tenants.ts) — add `updateTheme`, helpers, imports.
- [apps/web/app/s/[host]/layout.tsx](apps/web/app/s/[host]/layout.tsx) — resolve tenant + inject `<style>`.
- [apps/web/app/(platform)/dashboard/(shell)/theme/page.tsx](apps/web/app/(platform)/dashboard/(shell)/theme/page.tsx) — replace EmptyState with loader.
- [scratchpads/mvp-surfaces/verification-outstanding.md](scratchpads/mvp-surfaces/verification-outstanding.md) — add PR section for override + isolation tests.

## Security notes (iframe bridge) — owned by update_06

The preview bridge is a receiver of arbitrary `postMessage` events
on the tenant origin. Three protections, all in
`theme-preview-bridge.tsx`:

1. **Query-param gate**: bridge is a no-op unless `?theme-preview=1`
   is on the URL. Regular tenant visitors never run the listener.
2. **Origin allowlist**: incoming messages must come from the
   dashboard origin (prod: `app.modules.fm` or the canonical root
   domain; dev: `localhost:3000` / `127.0.0.1:3000`). Everything
   else is dropped silently.
3. **Shape validation**: the message type is a fixed literal
   (`'__modules-fm-theme-preview'`), the `css` payload runs through
   the same regex filter `serializeThemeToCss` uses before it hits
   the DOM. An attacker who both controls the dashboard origin and
   forges a matching message can already do anything else in the
   dashboard — there's no privilege escalation from the bridge.

The bridge never `eval`s, never runs `innerHTML` on attacker-provided
values, never writes to `localStorage` or cookies. It only sets
`style.textContent` on a fixed node and toggles a known class. A
successful attack has no persistent effect — refresh the iframe
and the injected override is gone.

## Verification (end-to-end, once all 7 updates have landed)

### Pre-flight (repo root — run at the start of each slice)

```bash
git checkout main && git pull              # or the previous slice branch
pnpm install --frozen-lockfile
pnpm typecheck                            # expect 11/11 green
pnpm modules:check-mount-paths            # green
pnpm modules:check-vercel-json            # green
pnpm db:seed                              # dev user + demo tenant + hero

# For update_02 (first code-landing slice):
git checkout -b theme-editor/update-02-core-foundation

# For update_03 onward (stacked):
git checkout -b theme-editor/update-03-editor-shell theme-editor/update-02-core-foundation
# `gh pr create --base theme-editor/update-02-core-foundation`
```

### Unit

`pnpm -F @modules-fm/tenant test` — all tests green, including the
name-drift and default-value-drift assertions against
`packages/ui/src/styles/globals.css`.

### Runtime — live iframe preview test (must pass)

a. `/dashboard/theme`. Right panel renders the iframe of
   `http://demo.localhost:3000/home?theme-preview=1` — tenant home
   visible inline.
b. In the left panel, change `--primary` → within ~100ms the
   iframe's primary-coloured elements visibly shift. **No save
   required** — the debounced server call hasn't fired yet.
c. Toggle mode switcher to Dark → iframe re-renders with `.dark`
   class applied; controls panel now shows the dark defaults /
   dark overrides. `--primary` change made in light mode is still
   present in light, not dark.
d. Switch the page picker from `home` to another published page
   (seed another page first if needed). Iframe navigates; theme
   overrides re-apply after the iframe's `ready` handshake.
e. Wait 500ms after the last edit → dirty banner flips to
   "Saved". `curl http://demo.localhost:3000/` now returns the
   saved overrides (independent of the iframe).
f. Open DevTools on the iframe → confirm the singleton
   `<style id="__modules-fm-theme-preview-override">` tag exists
   and holds the in-progress CSS.
g. **Security check**: from a random tab, run `window.open('http://demo.localhost:3000/home?theme-preview=1')`
   then try `win.postMessage({ type: '__modules-fm-theme-preview', css: ':root{--primary:red}' }, '*')`
   — origin check must reject (not coming from dashboard origin).
   Visit the tab; no theme override applied.

### Runtime — preset-paste test (must pass)

a. From the theme editor, expand the "Import preset" card. Paste a
   shadcn registry JSON block (copy one from
   [shadcn/create](https://ui.shadcn.com/create) or
   [tweakcn](https://tweakcn.com)) that includes both `light` and
   `dark`. Click **Preview** → the diff list shows N variables
   across both schemes, including the font-sans / font-display
   pulls. Click **Apply** → controls below populate for both
   modes → iframe preview instantly reflects the new theme →
   dirty banner shows "Saving…" → settles on "Saved".
b. `curl http://demo.localhost:3000/` → `<style>` reflects every
   pasted variable, alphabetically sorted, with the dark block
   behind `@media (prefers-color-scheme: dark)`.
c. Paste a raw CSS `:root { --primary: oklch(…); } .dark { --primary: …; }`
   block → Preview / Apply → same flow. Both schemes imported.
d. Paste a block containing `--not-a-real-var: red;` → warning lists
   the unknown key → Apply skips it; other valid vars land.
e. Paste garbage (`"hello"` / `{` / random text) → parser returns a
   user-friendly error banner, no network call.

### Runtime — fonts test (must pass)

f. Open the "Fonts" card. Select `font-sans = Fraunces` from the
   curated Google Fonts combobox. Within ~100ms the iframe
   preview's text changes to Fraunces; a new
   `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:wght@...">`
   is present in the iframe's `<head>`. Save debounces; `curl`
   of the live tenant URL returns the same `<link>` + the new
   `font-sans` in the injected `<style>`.
g. Switch to a free-form custom font name → CDN URL updates,
   fallback chain preserved if the family doesn't exist at Google
   (browser just falls through the CSS font-family stack).

### Runtime — the override test (must pass)

1. `supabase start` → `pnpm db:seed` → `pnpm dev` (web on :3000, docs on :3001).
2. Log in at `http://localhost:3000/login` (creds from `.env.local`).
3. Navigate to `/dashboard/theme`. Editor renders with default
    values as placeholders in light mode; preview iframe loads
    `demo.localhost:3000/home?theme-preview=1`.
4. Set `--primary` to `oklch(0.6 0.25 30)` (orange-red) in light
   mode. On input blur → iframe updates instantly (preview) →
   dirty banner "Saving…" flashes → settles on "Saved".
5. `curl http://demo.localhost:3000/` | grep style
   → response contains
   `<style>:root{--primary:oklch(0.6 0.25 30);}</style>` ahead of
   the rendered page body (confirms persisted, not just previewed).
6. Browser check on `http://demo.localhost:3000/`: inspect `<html>`,
   confirm computed `--primary` = `oklch(0.6 0.25 30)` and that the
   hero CTA button (if primary-coloured) renders in the new shade.
7. Navigate to `/dashboard/modules` → inspect HTML → **no** injected
   `:root{--primary:…}` tag. Platform chrome unchanged.
8. Toggle to dark mode in the editor → set a different `--primary`
   for dark → iframe updates; save. On a machine with OS dark
   mode set, `http://demo.localhost:3000/` renders with the dark
   primary; with OS light, the light primary.
9. Return to `/dashboard/theme`, click "Reset" next to `--primary`
   in light mode, wait for "Saved". `curl http://demo.localhost:3000/`
   → no `--primary` override in the `:root` block (the dark
   override set in step 8 remains inside the media-query block).
10. Set `--radius` to `1rem` → `curl` shows `--radius:1rem` under
    `:root` **and** inside the dark media block (radius is shared
    across modes) → browser inspect shows rounded elements with
    the new radius via the `calc(var(--radius) - 2px)` chain.
11. Set multiple vars across light + dark → preview iframe reflects
    the active mode → `curl` shows both blocks, each in
    alphabetical order.

### Platform isolation

`curl http://localhost:3000/dashboard/modules` → no `:root` override.
`curl http://localhost:3000/` (marketing) → no override. The
injection is bounded to `apps/web/app/s/[host]/layout.tsx`'s tree.

### Edge cases

- Unknown tenant host → `resolveTenant` returns `null` → no `<style>`
  emitted (covered by the null check in the layout).
- `tenants.theme = {}` (seed default) → `serializeThemeToCss` returns
  `''` → no `<style>` emitted.
- Invalid value snuck into DB somehow → serializer's regex filter
  drops that key → the rest of the overrides still render.
- Zod rejects an unknown var name from the client → server action
  returns `{ ok: false, error }` → dirty banner flips to "Failed".
- Preview bridge receives a message from an off-allowlist origin
  → silently dropped (no console noise; unit-testable).
- Iframe navigation away from `?theme-preview=1` (if an artist
  clicks an in-page link) → bridge effect cleanup removes the
  override style and the page reverts to the DB-stored theme.
  The dashboard can re-request by re-navigating the iframe.
- Google Fonts CDN blocked → font-family stack's generic fallback
  renders; theme still applies. Flag in docs.

### Drift / typecheck

`pnpm typecheck` — expect N/N green (count shouldn't change).
`pnpm modules:check-mount-paths` + `check-vercel-json` — unchanged,
green (no module graph changes).

## Follow-ups (not this workstream — log in `theme-editor/update_07.md`)

- Class-based dark-mode toggle on tenant sites. v1 uses
  `prefers-color-scheme`; a future slice can layer a user-facing
  `.dark`-class toggle button in the tenant chrome without
  reshaping storage.
- Curated preset gallery — pre-bundle a handful of popular
  shadcn-compatible themes (the stock shadcn light/dark sets,
  plus a few from the
  [10k+ ui.jln.dev catalogue](https://ui.jln.dev)) as one-click
  buttons above the paste box. Same Apply path.
- Build-time Google Fonts optimisation: once the curated list
  stabilises, generate `next/font/google` imports at build time
  for that list and swap the `<link>` tag for the local
  preloaded/subset fonts. Free-form fonts keep the runtime CDN
  path.
- Logo + favicon asset picker — gated on the asset pipeline slice.
- OKLCH colour picker component.
- Font-loading pipeline — `next/font` dynamic imports driven by
  the curated list, replacing the free-text shim.
- Theme presets / templates — pre-built override sets the artist
  can one-click apply.
- Extracting `bustTenantCaches` / `listTenantHosts` out of the four
  routers that now duplicate it into a shared helper in
  `packages/orpc/src/cache-bust.ts`.
