# update_05 — `packages/env` (typed env loader)

## Goal
Single place to declare and validate every env var the rest of the stack
reads. Server + client split so `@t3-oss/env-core`'s boundary enforcement
keeps secrets out of the client bundle.

## What changed
- `packages/env/package.json` — subpath exports `./server` and `./client`.
  Deps: `@t3-oss/env-core@0.11`, `zod@3.23`. Dev deps: workspace tsconfig,
  `@types/node` (needed so `process.env` types — see fix below), TS.
- `packages/env/tsconfig.json` — extends `@modules-fm/typescript-config/base.json`
  with Bundler resolution + `noEmit` (we ship TS source, consumers
  transpile).
- `packages/env/src/server.ts` — full server schema: platform identity
  (`NEXT_PUBLIC_ROOT_DOMAIN`, `NEXT_PUBLIC_APP_URL`), `DATABASE_URL`,
  Supabase new-style keys (`NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`), optional
  Vercel trio, `DEV_STUB_VERCEL` (string→boolean), `NODE_ENV` enum.
  `emptyStringAsUndefined: true`.
- `packages/env/src/client.ts` — only the four `NEXT_PUBLIC_*` keys the
  browser needs. `clientPrefix: 'NEXT_PUBLIC_'` makes env-core throw if
  anything else sneaks in. Explicit `runtimeEnv` map (required for Next
  client-side tree-shaking).
- `pnpm typecheck` in the package: clean.

## Decisions made
- **`@t3-oss/env-core`, not a hand-rolled Zod wrapper.** The docs suggested
  either; env-core gives the client-prefix enforcement for free and is
  already common in the Next ecosystem.
- **`DEV_STUB_VERCEL` is a string→boolean transform** (not `z.coerce.boolean`).
  `coerce.boolean` treats *any* non-empty string as `true`, so
  `DEV_STUB_VERCEL=false` in `.env.local` would evaluate to `true`. The
  explicit `'true'/'false'` enum + transform removes that footgun.
- **`@types/node` is a devDependency.** `process` typing is needed for the
  `runtimeEnv: process.env` lines; nothing in the package runtime depends
  on node. When a downstream package (e.g. a fully client-only package)
  uses `@modules-fm/env/client` it won't pull node types.
- **Kept `NEXT_PUBLIC_ROOT_DOMAIN` in server schema too.** Env-core allows
  a `NEXT_PUBLIC_*` key to appear in `server` (it's readable server-side),
  so edge/middleware code can read it through the server loader without a
  separate path.

## Open questions / blockers
- None right now. When `apps/web` lands, we'll validate the env is
  actually read at boot and surfaces a helpful error if `.env.local` is
  incomplete.

## State
complete. Next: update_06 — `packages/db` (Drizzle client, core schema,
first migration).

## For the next session
Read env via `import { serverEnv } from '@modules-fm/env/server'` in RSCs/
server actions and `import { clientEnv } from '@modules-fm/env/client'` in
browser code. The package is source-only (`noEmit`); consumers transpile it.
If you add a new env var, bump its declaration in whichever file covers it
AND update the `.env.local` template in `docs/getting-started.md §4` so the
next dev machine picks it up.
