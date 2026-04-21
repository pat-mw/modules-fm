# update_04 — Tooling configs (tsconfig, eslint, tailwind)

## Goal
Get the three shared-tooling packages in place so every downstream package
has a stable tsconfig base, a flat ESLint config, and a design-tokens
preset to extend.

## What changed
- `tooling/typescript-config/` — `package.json` (name `@modules-fm/typescript-config`),
  `base.json` (strict, ES2022, NodeNext, `noUncheckedIndexedAccess`, `isolatedModules`,
  `declaration`, `incremental`), `nextjs.json` (extends base; Bundler resolution,
  `jsx: preserve`, `noEmit`, Next plugin), `react-library.json` (extends base;
  Bundler resolution, `jsx: preserve`).
- `tooling/eslint-config/` — flat-config trio. `base.js` composes
  `@eslint/js` + `typescript-eslint` recommended with consistent-type-imports
  and underscore-prefixed unused-vars allowed. `react.js` extends base with
  `eslint-plugin-react` + `eslint-plugin-react-hooks`, `version: 'detect'`,
  and turns off `react/react-in-jsx-scope` + `react/prop-types`. `nextjs.js`
  layers on react with a placeholder comment explaining why we don't import
  `eslint-config-next` (no first-class flat export yet). Package declares
  deps on `eslint@^9`, `@eslint/js`, `typescript-eslint`, React plugins,
  `globals`.
- `tooling/tailwind-config/` — `preset.css` with a minimal `@theme` block
  (brand palette placeholders, Inter font stack) and a header comment
  explaining the v4 CSS-first consumption pattern:
  `@import "tailwindcss"; @import "@modules-fm/tailwind-config/preset.css";`.
  `package.json` exports `./preset.css`.
- `docs/monorepo.md` — the tooling tree sketch said `preset.ts`; replaced
  with `preset.css` and a one-line note about v4 being CSS-first. No other
  references to the preset existed.
- `pnpm install` — 4 workspace projects now (root + 3 tooling packages),
  225 transitive deps for the ESLint stack, clean install.
- Smoke test: imported `base.js` and `nextjs.js` in Node ESM — they load
  and expose 6 and 8 config objects respectively.

## Decisions made
- **Tailwind v4 (CSS-first), not v3.** The doc's `preset.ts` hint assumed a
  v3-style JS preset; v4's grain is CSS `@theme` + named layer files. Fixed
  the doc to match and shipped a `.css` preset. If some consumer later
  needs programmatic access to tokens (for e.g. a theme editor), we can
  add a TS file that mirrors the same tokens.
- **Skip `eslint-config-next`.** Next hasn't shipped a first-class flat
  export as of writing; composing it in the old-style way would force
  backwards-compat plumbing. The `nextjs.js` file carries a comment so a
  future session knows to add it once upstream is ready. React base + rule
  deltas are sufficient for now.
- **`noUncheckedIndexedAccess: true` in base tsconfig.** Catches a whole
  class of tenant-scoping bugs at compile time — if we index into an array
  of tenant rows without handling `undefined`, TS complains. Worth the cost.
- **No prettier config yet.** The docs don't list one; adding it unilaterally
  would be scope creep. If a session needs one, it can land in its own
  scratchpad update with the user's formatting preferences.

## Open questions / blockers
- None.

## State
complete. Next: update_05 — `packages/env` (Zod-validated env, server + client
subpaths, first package to consume `@modules-fm/typescript-config`).

## For the next session
Tooling packages are stable and importable. `packages/env` should be the
first consumer — add it as a `devDependency` on `@modules-fm/typescript-config`
(workspace:*) and extend `react-library.json` (or `base.json` — env is not
a React package; use base). When adding ESLint to any package,
`extends`/import chain: root project `eslint.config.js` →
`@modules-fm/eslint-config/nextjs` or `/react` or `/base`. Tailwind: import
`@modules-fm/tailwind-config/preset.css` inside a `globals.css` that also
`@import "tailwindcss";`.
