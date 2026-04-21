# update_06 — `packages/db` (Drizzle client, core schema, first migration)

## Goal
Land the persistence layer: Drizzle client pointed at local Supabase Postgres,
full core schema per architecture.md §5, a generated migration applied to
the running database, and the shared query helpers the tenant resolver will
consume.

## What changed
- `packages/db/package.json` — subpath exports (`.`, `./schema`,
  `./schema/core`, `./queries`, `./types`), drizzle-kit scripts
  (`db:generate`, `db:migrate`, `db:push`, `db:studio`, `db:seed`). Deps:
  `drizzle-orm@0.38`, `postgres@3.4`, `@modules-fm/env` (workspace). Dev
  deps: drizzle-kit, tsx, dotenv, @types/node, workspace tsconfig.
- `packages/db/tsconfig.json` — extends base with Bundler resolution.
- `packages/db/src/schema/core.ts` — all 9 core tables (profiles, tenants,
  tenant_members, custom_domains, modules, tenant_modules, pages,
  page_blocks, assets), 5 enums (tenant_status, domain_status, page_status,
  member_role, module_status), plus the two jsonb $type helpers
  (ModuleCapabilities, TenantTheme).
- `packages/db/src/schema/index.ts` — barrel. Currently just re-exports core;
  module-owned schemas land here as modules ship. Header comment spells out
  the pattern so the next module author doesn't have to grep.
- `packages/db/src/client.ts` — `drizzle(postgres(...), { schema })` with
  `prepare: false` (pgbouncer-txn-mode friendly; harmless locally).
- `packages/db/src/types.ts` — inferred `Select` / `Insert` types for every
  core table.
- `packages/db/src/queries/` — `tenants.ts` (`loadTenantByHost`,
  `loadEnabledModules`, `loadTenantContextByHost`) and `pages.ts`
  (`getPageWithBlocks`). The tenant helpers consume a `rootDomain` argument
  so the edge-vs-server split stays clean.
- `packages/db/drizzle.config.ts` — reads `.env.local` via `dotenv` then
  pulls `DATABASE_URL` directly from `process.env` (not via `serverEnv` —
  see decision below).
- `packages/db/drizzle/0000_panoramic_power_pack.sql` — generated migration,
  applied. 9 tables created in local Postgres; verified via
  `psql \dt public.*`.
- `docs/architecture.md` §5 — `modules.slug` is now a UNIQUE constraint,
  not a unique index, so FKs from `tenant_modules.module_slug` and
  `page_blocks.module_slug` can target it. The original spec used
  `uniqueIndex`, which Postgres rejects as an FK target. Added a comment
  explaining why.

## Decisions made
- **drizzle.config.ts reads `process.env.DATABASE_URL` directly, not
  `serverEnv`.** Two bugs collided: (1) drizzle-kit compiles the config
  to CJS via esbuild; `import.meta.dirname` comes back empty and
  `dotenv.config({ path })` can't be resolved from a relative path
  without it. (2) ESM imports hoist before inline statements, so even
  with the right path, `import { serverEnv }` would evaluate before
  `config()` loaded `.env.local`. Solution: `import dotenv; config({ path: resolve(process.cwd(), '../../.env.local') }); then read process.env.DATABASE_URL` — no env validator involvement. drizzle-kit only
  needs the URL anyway; full server env validation would trip on e.g.
  SUPABASE_SECRET_KEY when all we're doing is DDL.
- **`modules.slug` as UNIQUE constraint instead of unique index.**
  Postgres rule: `FOREIGN KEY` targets must be PK or UNIQUE CONSTRAINT.
  A unique INDEX doesn't qualify. The original architecture.md spec had
  `uniqueIndex`, which errored at `db:migrate` time. Changed to
  `.unique('modules_slug_key')` (creates the constraint + backing index
  in one go) and updated the doc so future sessions don't reintroduce
  the bug.
- **`loadTenantByHost` takes `rootDomain` as a parameter** instead of
  importing `clientEnv`. Keeps the DB package independent of the
  env-loading strategy; the caller (tenant resolver, update_09) wires
  `NEXT_PUBLIC_ROOT_DOMAIN` in.
- **No auth-schema FK on `profiles.id`.** The doc spells out that
  `profiles.id` matches `auth.users.id` but doesn't declare an FK — auth
  lives in its own schema managed by Supabase, and a trigger populates
  `profiles` on user insert. Mirrored that: no FK, docstring explains.
- **Soft cycle expected.** `schema/index.ts` will eventually re-export
  `@modules-fm/modules/<slug>/schema`, creating a workspace dep cycle
  (db ↔ modules). pnpm handles that; the barrel is the only place it
  shows up.

## Open questions / blockers
- Seed (`src/seed.ts`) not written yet. `pnpm db:seed` as a script points
  at `tsx src/seed.ts` but the file doesn't exist. Lands in update_16
  (after modules are registered and we know the shape of a seeded tenant).
  For now `pnpm db:seed` will just error, which is fine.
- RLS policies not authored yet. The architecture spec §5 has a SQL
  template; we'll add them when the first unauthenticated tenant read
  path lights up.

## State
complete — local Postgres contains the full core schema, migration applied,
typecheck clean.

## For the next session
`packages/db` is the source of truth for core tables and a shared client.
To add a module table: write `packages/modules/src/<slug>/schema.ts`, then
add `export * from '@modules-fm/modules/<slug>/schema';` to
`packages/db/src/schema/index.ts`, then `pnpm db:generate && pnpm db:migrate`
from anywhere (scripts are root-filtered). If drizzle-kit complains about
missing env vars, double-check `.env.local` at the repo root has
`DATABASE_URL` set — the config reads it via dotenv, not via the full
`serverEnv`.
