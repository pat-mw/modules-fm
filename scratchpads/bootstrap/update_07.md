# update_07 — `packages/ui` (shadcn base + primitives)

## Goal
Land `packages/ui` as the shared design system: shadcn configured in monorepo
mode, a Tailwind v4 stylesheet that layers on top of
`@modules-fm/tailwind-config`, the `cn()` util, and the seven primitives the
bootstrap plan calls for — `button input card dialog form label textarea` —
plus empty `brand/` and `blocks/` directories for our own authored
components.

## Plan

1. **Package scaffold.** Write `packages/ui/package.json` with subpath
   exports (`./components/*`, `./hooks/*`, `./lib/*`, `./styles/globals.css`,
   `./components.json`), a `typecheck` script, and the expected shadcn
   runtime deps (`class-variance-authority`, `clsx`, `tailwind-merge`,
   `lucide-react`, relevant `@radix-ui/*` primitives, `react-hook-form`,
   `@hookform/resolvers`, `zod`). Dev deps: `tailwindcss@^4`,
   `@modules-fm/typescript-config`, `@modules-fm/tailwind-config`, `react`
   types. `react`/`react-dom` as peer deps.
2. **tsconfig.** Extend `@modules-fm/typescript-config/react-library.json`.
3. **components.json.** Tailwind v4 mode (`tailwind.config: ""`, css points
   at `src/styles/globals.css`, `cssVariables: true`, `baseColor: "neutral"`,
   `style: "new-york"`, `rsc: true`, `iconLibrary: "lucide"`). Aliases per
   `docs/monorepo.md`:
   - `components` / `ui` → `@modules-fm/ui/components`
   - `hooks` → `@modules-fm/ui/hooks`
   - `lib` → `@modules-fm/ui/lib`
   - `utils` → `@modules-fm/ui/lib/utils`
   Include the four external registries (`@shadcn`, `@magicui`, `@originui`,
   `@aceternity`) so future installs work out of the box.
4. **`src/lib/utils.ts`.** Standard `cn()` wrapper over `clsx` + `tailwind-merge`.
5. **`src/styles/globals.css`.** `@import "tailwindcss"`; `@import
   "@modules-fm/tailwind-config/preset.css"`; shadcn's `@layer base` with CSS
   variables for light + `.dark` themes using `oklch()` values (neutral base,
   matching shadcn's current output). Define the `--color-*` tokens mapped
   from those CSS variables so Tailwind utility classes like `bg-background`
   and `text-foreground` work.
6. **Install components.** Run `pnpm dlx shadcn@latest add button card
   dialog form input label textarea` from inside `packages/ui`. This writes
   each component to `src/components/` and pulls in required radix/
   react-hook-form deps. If the CLI tries to write to a weird path (e.g.
   because there's no `apps/web` yet), intercept and adjust.
7. **Brand + blocks scaffolding.** `src/components/brand/.gitkeep` and
   `src/components/blocks/.gitkeep` — empty dirs for our authored work.
8. **Hooks dir.** Empty `src/hooks/` with a `.gitkeep` so the subpath export
   resolves cleanly.
9. **Typecheck.** `pnpm --filter @modules-fm/ui typecheck` must pass.
10. **Commit** as `bootstrap: update_07 — @modules-fm/ui (shadcn primitives)`.

## Decisions to make

- **Single-package `shadcn init` vs monorepo init.** The monorepo flow
  scaffolds `apps/web` too; we don't want to touch it yet (update_11 owns
  the Next.js app). So we treat `packages/ui` as a stand-alone shadcn
  package for now and hand-author the `components.json` to match the
  monorepo aliases `docs/monorepo.md` calls for. When `apps/web` lands, it
  will get its own `components.json` that delegates every alias back to
  `@modules-fm/ui`, and CLI `add` calls from inside `apps/web` will route
  components into this package.
- **`components.json` at package root vs `src/`.** Shadcn expects it at the
  package root; keep it there.
- **Commit `components.json`.** Yes. It's a config file consumed by the CLI
  and needs to be identical across machines.

## Open questions / blockers
- The doc example of `components.json` contains `"tailwind": { "config": "" }`.
  Shadcn CLI 3.x may prefer omitting `config` entirely in v4 mode. Will
  verify what `shadcn add` emits.
- If `shadcn add` refuses to run without a detected framework, fall back to
  copying component source from the shadcn registry manually into
  `src/components/` — same output, just no CLI convenience.

## State
in progress — starting execution now.
