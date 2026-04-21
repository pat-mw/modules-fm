# update_07 — `packages/ui` (shadcn base + primitives)

## Goal
Land `packages/ui` as the shared design system: shadcn configured in
monorepo-friendly mode, a Tailwind v4 stylesheet that layers on top of
`@modules-fm/tailwind-config`, the `cn()` util, and the seven primitives the
bootstrap plan calls for — `button input card dialog form label textarea` —
plus empty `brand/`, `blocks/`, `hooks/` directories.

## What changed

- `packages/ui/package.json` — subpath exports (`./components/*`,
  `./hooks/*`, `./lib/*`, `./styles/globals.css`, `./components.json`),
  `typecheck` script, runtime deps: `radix-ui` (the unified package — shadcn
  switched from per-primitive `@radix-ui/*` packages in newer versions),
  `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`,
  `tw-animate-css`, `react-hook-form`, `@hookform/resolvers`, `zod`. Peer
  deps: `react@^19`, `react-dom@^19`. Dev deps: tailwindcss v4,
  `@modules-fm/tailwind-config`, `@modules-fm/typescript-config`, react types.
- `packages/ui/tsconfig.json` — extends `react-library.json` with `noEmit`.
  (Originally included `@/*` paths; removed after switching to package-name
  self-imports — see decisions below.)
- `packages/ui/components.json` — shadcn CLI config. Tailwind v4 mode,
  aliases pointing at `@modules-fm/ui/*`, and the four external registries
  (`@shadcn`, `@magicui`, `@originui`, `@aceternity`) wired so `shadcn add`
  from inside `apps/web` (update_11) routes components into this package.
- `packages/ui/src/lib/utils.ts` — standard `cn()` wrapper over `clsx` +
  `tailwind-merge`.
- `packages/ui/src/styles/globals.css` — Tailwind v4 CSS-first entry:
  `@import "tailwindcss"`, `@import "@modules-fm/tailwind-config/preset.css"`,
  `@import "tw-animate-css"`, `@custom-variant dark`, light + `.dark` CSS
  variables (neutral base, oklch values — matches shadcn new-york output),
  `@theme inline` block mapping every CSS var to a Tailwind `--color-*` /
  `--radius-*` token, `@layer base` that applies `border-border` +
  `bg-background text-foreground`.
- `packages/ui/src/components/{button,card,dialog,form,input,label,textarea}.tsx`
  — seven shadcn primitives. Fetched straight from the shadcn v4 registry
  (`https://ui.shadcn.com/r/styles/new-york-v4/<name>.json`) and written to
  disk. Internal imports rewritten from `@/lib/utils` →
  `@modules-fm/ui/lib/utils` and `@/registry/new-york-v4/ui/button` →
  `@modules-fm/ui/components/button` so everything resolves via the package
  name.
- `packages/ui/src/components/{brand,blocks}/.gitkeep`,
  `packages/ui/src/hooks/.gitkeep` — empty dirs for authored components +
  hooks that a future session will populate.
- `pnpm install` — 7 workspace projects now, clean install.
- `pnpm --filter @modules-fm/ui typecheck` — passes.

## Decisions made

- **Skipped `shadcn init`'s monorepo flow.** Plan was to run
  `pnpm dlx shadcn@latest init` in monorepo mode. That flow expects to
  detect a Next.js `apps/web`, which doesn't exist yet (update_11 owns it).
  Running `shadcn init` inside `packages/ui` produces
  `✖ Verifying framework — could not detect a supported framework`, which
  blocks any subsequent `shadcn add` call with "Invalid configuration".
  Two paths forward: (a) stub `apps/web` prematurely, or (b) install
  components by hand from the registry. Chose (b) — smaller, doesn't leak
  into update_11's scope. The `components.json` we author matches what
  the monorepo flow would have produced, so a future `shadcn add` call
  (once `apps/web` lands) will work transparently.
- **Unified `radix-ui` package, not per-primitive `@radix-ui/*`.** The
  current shadcn registry (`new-york-v4`) imports Radix primitives via
  `import { Slot } from "radix-ui"` — a single meta-package that
  re-exports everything. Much less dep churn than tracking individual
  packages.
- **Package-name self-imports, not `@/*` tsconfig paths.** Two reasons:
  (1) future `shadcn add` runs from `apps/web` will generate components
  using the `components.json` aliases, which are `@modules-fm/ui/*` —
  keeping all imports uniform avoids a mix of styles. (2) `@/*` tsconfig
  paths work for typecheck but don't survive bundling in a downstream app
  unless every consumer sets up matching paths — the package-name path
  works everywhere because it's resolved by node module resolution +
  package.json `exports`.
- **`noUncheckedIndexedAccess` is inherited from base tsconfig** and the
  shadcn source passes it cleanly. If a future shadcn update introduces
  array indexing that trips this check, the fix is per-file, not a global
  relaxation.
- **`.gitkeep` over conditional export.** Empty `brand/` and `blocks/`
  dirs are tracked with `.gitkeep`. Simpler than conditionally exporting
  a subpath only when files exist; future sessions just drop components
  in and they're importable.
- **No per-registry folder organisation.** Per the `docs/monorepo.md`
  recommendation — flat for CLI-installed components, `brand/` and
  `blocks/` for authored ones. If cross-registry name collisions become
  a real problem later, a `scripts/organize-ui.ts` can resort files.

## Open questions / blockers

- The globals.css can't be end-to-end verified until Tailwind v4 runs
  against it inside an app build (update_11). The CSS syntax mirrors
  shadcn's current template verbatim, so confidence is high, but there
  may be an `@apply` rule or variant that fails until a real Tailwind
  pass happens.
- Running `shadcn add` from inside `apps/web` (update_11) will *generate*
  components with `@modules-fm/ui/*` imports into `packages/ui`, which
  exactly matches the style of the hand-installed components. If the CLI
  ever emits a different import style, this convention needs revisiting.

## State
complete — 7 shadcn primitives installed, `pnpm --filter @modules-fm/ui
typecheck` passes, brand + blocks + hooks scaffolded for future work.

**Post-CI rebase (Apr 2026):** After PR #3 landed GitHub Actions on `main`,
this branch was rebased onto the updated `main` so CI runs against the new
code. The rebase was clean (no conflicts) and `pnpm typecheck` still passes
(3 tasks: env, db, ui).

## For the next session

`packages/ui` is now the canonical design-system package. Import shadcn
primitives as `import { Button } from '@modules-fm/ui/components/button'`.
Global styles are consumed as one import from `apps/web/app/globals.css`:

```css
@import "@modules-fm/ui/styles/globals.css";
```

That one import pulls in Tailwind v4, the brand preset, shadcn theme
variables, and `tw-animate-css`. To add more shadcn primitives *before*
`apps/web` lands, fetch the registry JSON directly and rewrite the
`@/lib/utils` / `@/registry/new-york-v4/ui/*` imports to
`@modules-fm/ui/lib/utils` / `@modules-fm/ui/components/*`. Once
`apps/web` exists, run `pnpm dlx shadcn@latest add <name>` from there and
the CLI will route into `packages/ui` automatically.

Next up: update_08 — `packages/auth` (Supabase client factories with
`/server` + `/client` subpaths, session helpers, login/signup/reset
forms — consumes `packages/ui` for form primitives).
