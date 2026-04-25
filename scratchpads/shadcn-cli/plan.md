# Plan — restore the shadcn CLI in our turborepo

## Context

The bootstrap workstream (update_07, update_17) and several `mvp-surfaces`
updates (06, 07) document a "handrolled" shadcn pattern: fetch each
component's registry JSON by hand, rewrite `@/lib/utils` →
`@modules-fm/ui/lib/utils`, write to disk. The justification recorded in
`bootstrap/update_17` was:

> Our `packages/ui/components.json` uses a Tailwind v4 (CSS-first) shape
> with `tailwind.config = ""`; modern shadcn CLI rejects that as
> "Invalid configuration".

That conclusion was wrong (or at least incomplete). The official shadcn
`templates/next-monorepo` *also* uses `"config": ""` for Tailwind v4
([packages/ui/components.json](https://github.com/shadcn-ui/ui/blob/main/templates/next-monorepo/packages/ui/components.json)).
The actual blocker is two unrelated config gaps that the CLI's framework
detection trips on.

Reviving the CLI is worth doing now: slice F (links), G (shows), and H
(theme editor) all want more shadcn primitives (`switch`, `select`,
`tabs`, `separator`, `popover`, `radio-group`, …). Each one takes ~5
minutes of registry-json plumbing + manual import rewrites today. With
the CLI working, it's `pnpm dlx shadcn@latest add <name>` and done.

## Root cause

The shadcn CLI (`packages/shadcn/src/utils/get-project-info.ts`) does
two things on every run:

1. Detects framework from config files (`next.config.*`, `vite.config.*`,
   etc.) — we have `apps/web/next.config.ts`, so Next.js detection passes.
2. Calls `getTsConfigAliasPrefix()`, which loads tsconfig and looks for
   the first alias prefix that points at `./`, `./src/`, `./app/`, or
   `./resources/js/`.

Step 2 fails for us because **neither `apps/web/tsconfig.json` nor
`packages/ui/tsconfig.json` declares a `paths` map**. The base configs in
`tooling/typescript-config/*` don't declare paths either. With no
prefix, the CLI bails out with the "could not detect a supported
framework" / "Invalid configuration" surface that update_07 and
update_17 observed.

A second, smaller gap: the official monorepo flow scaffolds **two**
`components.json` files — one in `packages/ui` (we have it) and one in
`apps/web` (we don't). Without the `apps/web` config, even after fixing
tsconfig, `shadcn add` from `apps/web` would land components in the
wrong place.

## What to change

Three small edits, modelled directly on the official template's shape
([apps/web/tsconfig.json](https://github.com/shadcn-ui/ui/blob/main/templates/next-monorepo/apps/web/tsconfig.json),
[packages/ui/tsconfig.json](https://github.com/shadcn-ui/ui/blob/main/templates/next-monorepo/packages/ui/tsconfig.json),
[apps/web/components.json](https://github.com/shadcn-ui/ui/blob/main/templates/next-monorepo/apps/web/components.json)):

### 1. `apps/web/tsconfig.json` — add `paths`

```jsonc
{
  "extends": "@modules-fm/typescript-config/nextjs.json",
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@/*": ["./*"],
      "@modules-fm/ui/*": ["../../packages/ui/src/*"]
    },
    "plugins": [{ "name": "next" }]
  },
  "include": [
    "next-env.d.ts",
    "next.config.ts",
    "**/*.ts",
    "**/*.tsx",
    ".next/types/**/*.ts"
  ],
  "exclude": ["node_modules", ".next", "dist"]
}
```

- `@/*` → satisfies the CLI's prefix scan and matches the template's
  app-local convention. We don't currently use `@/…` imports anywhere
  in `apps/web` (verified — 0 matches), so this is purely additive.
- `@modules-fm/ui/*` → maps the package import to source. Today this
  resolves via `@modules-fm/ui`'s `package.json` `exports` field; the
  tsconfig path overlays redundantly with no behavioural change for TS,
  but the CLI's `tsconfig-paths` resolver needs it explicitly.

### 2. `packages/ui/tsconfig.json` — add `paths`

```jsonc
{
  "extends": "@modules-fm/typescript-config/react-library.json",
  "compilerOptions": {
    "baseUrl": ".",
    "noEmit": true,
    "paths": {
      "@modules-fm/ui/*": ["./src/*"]
    }
  },
  "include": ["src/**/*.ts", "src/**/*.tsx"],
  "exclude": ["node_modules", "dist"]
}
```

Same justification — gives the CLI a prefix to find and lets it resolve
`packages/ui/components.json`'s `aliases.components =
"@modules-fm/ui/components"` back to a real folder.

### 3. `apps/web/components.json` — new file

```jsonc
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "new-york",
  "rsc": true,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "../../packages/ui/src/styles/globals.css",
    "baseColor": "neutral",
    "cssVariables": true,
    "prefix": ""
  },
  "iconLibrary": "lucide",
  "aliases": {
    "components": "@/components",
    "hooks": "@/hooks",
    "lib": "@/lib",
    "utils": "@modules-fm/ui/lib/utils",
    "ui": "@modules-fm/ui/components"
  },
  "registries": {
    "@shadcn":     "https://ui.shadcn.com/r/{name}.json",
    "@magicui":    "https://magicui.design/r/{name}.json",
    "@originui":   "https://originui.com/r/{name}.json",
    "@aceternity": "https://ui.aceternity.com/registry/{name}.json"
  }
}
```

- `style: "new-york"` matches `packages/ui/components.json`. Existing
  primitives were fetched from `new-york-v4`, which is the v4 variant of
  the same style — the CLI auto-resolves to v4 when it detects
  Tailwind v4.
- `tailwind.css` points at the shared `globals.css` so the CLI doesn't
  try to re-init Tailwind in `apps/web`.
- `aliases.ui = "@modules-fm/ui/components"` is what makes
  `pnpm dlx shadcn@latest add @shadcn/separator` from inside `apps/web`
  install into `packages/ui/src/components/separator.tsx` — the docs'
  monorepo promise.
- `aliases.utils = "@modules-fm/ui/lib/utils"` keeps the `@/lib/utils`
  rewrite the registry templates expect, pointing at our package.
- App-local aliases (`components`, `hooks`, `lib`) point at `@/…` for
  blocks that genuinely belong inside `apps/web` (e.g. the Vercel
  Platforms blocks from `bootstrap/update_17`). Today we have no `@/…`
  imports, so nothing breaks; future app-local installs will land in
  `apps/web/components/`, `apps/web/hooks/`, `apps/web/lib/` — matching
  the official template.
- Registries section preserved verbatim from `packages/ui/components.json`.

## Why this won't break anything

- **`radix-ui` meta vs. `@radix-ui/react-*`.** Verified the live
  `https://ui.shadcn.com/r/styles/new-york-v4/button.json` registry
  imports `import { Slot } from "radix-ui"` and lists `radix-ui` (the
  meta-package) as the only dep. Matches our existing primitives. New
  CLI installs won't introduce per-primitive packages.
- **Existing `@modules-fm/ui` package-name self-imports** keep working
  — they resolve via `package.json` `exports` first; tsconfig paths
  are additive at the TS layer.
- **Tailwind v4 setup unchanged.** `apps/web/app/globals.css` still
  imports the shared `@modules-fm/ui/styles/globals.css` and emits the
  `@source` directives for the workspace packages. The new
  `apps/web/components.json` only documents the css file's location for
  the CLI; nothing in the build pipeline reads `components.json`.
- **No file relocations or rewrites.** The seven existing primitives
  (`button`, `card`, `dialog`, `dropdown-menu`, `form`, `input`,
  `label`, `table`, `textarea`, `tooltip`) stay where they are with
  their current imports.

## Critical files

- `apps/web/tsconfig.json` — modify
- `packages/ui/tsconfig.json` — modify
- `apps/web/components.json` — new file
- `apps/docs/content/docs/monorepo.mdx` — strike the "by hand only" note
  in the §"shadcn CLI" section; restore the original `pnpm dlx
  shadcn@latest add` instructions.
- `scratchpads/mvp-surfaces/update_01.md` — update the
  "Vercel Platforms blocks were fetched from the registry by hand"
  ground rule. The block-source-by-hand decision still stands for
  registry blocks that import app-specific server actions (it's a
  separation-of-concerns decision, not a CLI workaround), but the
  reasoning ("CLI trips on our Tailwind v4 / empty `tailwind.config`
  shape") needs correcting.
- `scratchpads/mvp-surfaces/update_NN.md` — new scratchpad for the
  fix itself.
- (Optional, not in this slice) `.claude/commands/warm.md` if the
  ground-rule list there references the workaround.

## Verification

End-to-end check that the CLI now works:

1. `pnpm install --frozen-lockfile` (no dep changes expected, but
   confirms lockfile is clean).
2. `pnpm typecheck` — expect 11/11 green. Adding tsconfig `paths`
   shouldn't change resolution of any current import (existing imports
   already resolve via package `exports`).
3. From `apps/web/`, run a low-stakes registry add:
   `pnpm dlx shadcn@latest add @shadcn/separator`.
   Expected outcome: a new `packages/ui/src/components/separator.tsx`
   appears with `import { cn } from "@modules-fm/ui/lib/utils"` and
   `import { Separator as SeparatorPrimitive } from "radix-ui"`.
4. `pnpm typecheck` again — still 11/11 green.
5. Add a temporary `<Separator />` import to a page (e.g.
   `apps/web/app/(platform)/dashboard/page.tsx`), `pnpm dev`, navigate
   to `/dashboard`, confirm it renders with the right divider styling
   under our brand tokens (border colour matches `--border`).
6. Revert the temporary `<Separator />` insertion. Keep the
   `separator.tsx` primitive — it's a useful free win.
7. Repeat once from inside `packages/ui/` with a different primitive
   (e.g. `pnpm dlx shadcn@latest add @shadcn/popover`) to confirm the
   CLI works from either workspace.
8. `pnpm modules:check-mount-paths && pnpm modules:check-vercel-json`
   — sanity, unrelated to this change.

If step 3 fails with the same "Invalid configuration" error, the next
investigation target is the CLI version: pin to the version the
official template uses (`gh api repos/shadcn-ui/ui/contents/templates/next-monorepo/package.json`)
and retry.

## Out of scope

- Re-installing existing handrolled primitives via the CLI to "regenerate"
  them. The current files are byte-correct; rerunning the CLI would
  just produce identical output.
- Migrating Vercel Platforms blocks (`apps/web/app/(platform)/dashboard/domains/_components/`)
  back to a CLI-driven flow. They live in `apps/web` because they import
  app-specific server actions; that's an independent architectural
  decision, not a CLI workaround.
- Touching `apps/ui-smoke`'s tsconfig. It doesn't call `shadcn add`
  and doesn't need the prefix.
