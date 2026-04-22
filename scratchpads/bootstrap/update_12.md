# update_12 — `packages/module-kit` (SDK for module authors)

## Goal

Ship `@modules-fm/module-kit`, the source-only SDK every future module
imports from. It's the contract layer between `@modules-fm/orpc`
(procedure factories + context types) and the still-to-come
`@modules-fm/modules` catalog (update_13 ships the hero module as the
first real consumer). Deliberately small: inference helpers +
re-export facade, no runtime logic beyond the migration walker.

## What changed

### `packages/module-kit/` — new package

- `package.json` — `@modules-fm/module-kit`. Source-only (same pattern
  as `auth`/`tenant`/`orpc`): exports map pointing at `src/*.ts`, no
  build step. Runtime deps: `@modules-fm/db` (for the
  `ModuleCapabilities` type re-export), `@modules-fm/orpc` (for the
  procedure + context-type re-exports), `zod`. Peer dep: `react@^19` for
  `ComponentType` in `BlockDef`. Subpath exports for the three
  surfaces module authors may want in isolation (`./types`,
  `./procedures`, `./versioning`).
- `tsconfig.json` — extends `base.json`, `noEmit: true`,
  `declaration: false`. Declaration off for the same reason
  `packages/orpc` disables it: the kit re-exports oRPC's
  deeply-generic procedure factories, and declaration emit trips
  TS2742 on inferred types even though runtime inference is correct.
  Documented inline.

### `src/types.ts`

Pure types, no runtime imports.

- `Capabilities` — re-exports `ModuleCapabilities` from
  `@modules-fm/db/schema/core`. The `modules.capabilities` JSONB
  column is the authoritative shape; duplicating would bit-rot.
- `Manifest` — `{ slug, version, name, description?, category,
  iconUrl?, capabilities }`. Matches the `modules` catalog row's
  authored fields.
- `TenantContext` — re-exports `ResolvedTenant` from
  `@modules-fm/orpc`, which sources it from
  `@modules-fm/tenant`'s `resolveTenant`. Routing through `orpc`
  keeps the kit's dep graph narrow (two workspace packages
  instead of three).
- `BlockRenderProps<TConfig>`, `BlockEditorProps<TConfig>`,
  `BlockDef<TConfig>` — the full block contract. `TConfig` flows
  from `schema: ZodType<TConfig>` through `default` and the two
  component types.
- `ModuleDashboardSlots` — optional `{ Manager?, Settings? }`
  components mounted at `/dashboard/modules/<slug>`. Block-only
  modules omit this.
- `ModuleExport<TSettings>` — the `default`-export shape each
  module's `index.ts` produces. `orpcRouter` is typed `unknown`
  intentionally (see "Decisions made" below).

### `src/define.ts`

- `defineBlock<TConfig>(def) => def` — identity with `TConfig`
  inference pinned.
- `defineModule<TSettings>(mod) => mod` — same shape for module
  entries. Both are runtime `(x) => x`; the generics exist purely
  so module authors don't need explicit annotations.

### `src/procedures.ts`

Pure re-export barrel. Splits value vs. type re-exports correctly:

- Runtime: `moduleProcedure`, `publicTenantProcedure` (must be
  `export { ... } from` — procedures are called at module-init
  time by the fetch handler).
- Types: `AuthUser`, `BaseContext`, `ModuleContextExtras`,
  `ResolvedTenant`, `TenantContextExtras`, `TenantModuleLoader`
  (`export type { ... } from`).

### `src/versioning.ts`

Block-config migration helper — addresses architecture.md §7's
"if stored version < current, run the module's `migrations[version]`
function to upgrade config in memory" contract.

- `Migration<TFrom, TTo>` — `{ from, to, migrate }`.
- `defineMigration<TFrom, TTo>` — identity helper.
- `runMigrations(stored, target, config, migrations)` — walks the
  chain step by step, each step's `from` must match the previous
  `to`. Throws on gap (silent skip = data corruption), throws on
  downgrade (`stored > target`). Typed as
  `readonly Migration<any, any>[]` for the migrations parameter
  because migration chains are inherently heterogeneous — see
  "Decisions made".

### `src/index.ts`

Barrel re-exporting everything from the four files above.

## Verification

| Check | Result |
|-------|--------|
| `pnpm install` | clean, 13 workspace projects (+1 from update_11's 12) |
| `pnpm --filter @modules-fm/module-kit typecheck` | pass, 0 errors |
| `pnpm typecheck` (turbo) | 9/9 pass (adds module-kit to the prior 8) |
| `pnpm build` (turbo) | 2/2 pass (apps/web + apps/ui-smoke unchanged) |
| Throwaway probe `src/__probe__.ts` | defineBlock / defineModule / defineMigration / runMigrations inference all resolve correctly; deleted before commit |

The probe exercised:
- `defineBlock({ schema: z.object({ n: z.number(), label: z.string() }), ... })` → `config.n: number`, `config.label: string` inside Render/Editor; `default` typed the same.
- `defineModule({ manifest, blocks, settingsSchema })` with and without optional fields.
- `defineMigration<V1, V2>` / `defineMigration<V2, V3>` assembled into `runMigrations(1, 3, config, [m12, m23])`.
- `runMigrations(3, 3, config, [])` no-op path.

## Decisions made

- **`Capabilities` re-exported from `@modules-fm/db`, not redeclared.**
  The `modules.capabilities` JSONB column and module manifests must
  agree on shape. Duplicating the type here would drift; the kit
  re-exports the authoritative one. Same pattern `@modules-fm/orpc`
  uses for `Tenant`, `Profile`, etc.
- **`TenantContext` sourced through `@modules-fm/orpc`, not
  `@modules-fm/tenant` directly.** The kit's only workspace
  runtime deps are `@modules-fm/db` (for `Capabilities`) and
  `@modules-fm/orpc` (for procedures). Pulling
  `@modules-fm/tenant` just for the `ResolvedTenant` type would
  widen the graph for no benefit — `orpc` already re-exports it.
- **`ModuleExport.orpcRouter` is typed `unknown`.** oRPC's router
  types are deeply generic (Builder<Contract<Procedures>>...);
  pinning them here would either leak the generics into every
  consumer or force casts at every declaration. Modules export
  their router with its own full type at declaration, and the
  eventual root-router composer in `apps/web/server/root-router.ts`
  imports the router directly from the module package — the
  kit isn't on that type-flow path.
- **`runMigrations` takes `readonly Migration<any, any>[]` instead
  of `readonly Migration[]`.** Migration chains are heterogeneous
  (each step has distinct `TFrom`/`TTo`), and TypeScript is
  invariant on the `migrate: (config: TFrom) => TTo` parameter
  position. `Migration<V1, V2>` is not assignable to
  `Migration<unknown, unknown>`. `Migration<any, any>` accepts any
  step, while `defineMigration<TFrom, TTo>` still gives precise
  inference *inside* each migration's body. Alternative was a
  tuple-based chain type — rejected as over-engineered for a
  surface that's typically 1–3 migrations deep.
- **`declaration: false` in tsconfig.** Same rationale as
  `packages/orpc/tsconfig.json`: oRPC's inferred procedure types
  reference internal `@orpc/contract` shared modules. Declaration
  emit trips TS2742 even though runtime inference is correct. The
  kit ships source (consumers transpile), so `.d.ts` files are
  never needed. Documented inline.
- **Subpath exports beyond `.` are opt-in, not required.** Module
  authors in practice will always import from the root barrel. The
  `./types` / `./procedures` / `./versioning` subpaths are there
  for build-time scripts that want one surface in isolation (e.g.
  `@modules-fm/modules/scripts/sync.ts` will only read
  `Manifest`). Same pattern `tenant` and `orpc` already use.
- **Probe file deleted before commit.** The probe proved inference
  works, but it's not part of the package's public surface — the
  real consumer is the hero module in update_13. Committing it
  would add maintenance burden with no upside. Documented the
  smoke in this scratchpad so the next session can trust it ran.

## Open questions / blockers

- **No runtime exercise until update_13.** Source-only packages can't
  be runtime-tested in isolation; the kit's first real exercise is
  the hero module. If a type slipped past typecheck (e.g. Zod-to-
  Render config-type flow broke for a real schema shape), update_13
  surfaces it.
- **`.env.local` is missing at the worktree root.** Builds fail
  without it because `@modules-fm/env`'s validator runs during
  Next's "Collect page data" phase. Copied from the main worktree
  to unblock local verification; not committed (gitignored). CI
  uses the placeholder env block in `.github/workflows/ci.yml`.
  The per-app `.env.local` symlinks (`apps/web/.env.local`,
  `apps/ui-smoke/.env.local`) are likewise local-only — these are
  per-worktree / per-machine ceremony, not tracked. Matches
  update_11's decision to drop the `predev` symlink script (which
  broke CI).
- **VS Code TS version.** Carries forward from update_10/11. The
  kit re-exports oRPC procedure factories, so the same
  workspace-TS-version requirement applies — tsserver using a
  pre-5.4 TS will misresolve `NoInfer<T>` in re-exported oRPC types.
  `TypeScript: Select TypeScript Version` → Use Workspace Version
  remains a per-machine ritual; still deferred on committing
  `.vscode/settings.json` until more contributors join.

## State

complete — 9/9 typecheck, 2/2 build, type-inference smoke (via
`__probe__.ts`) passed for `defineBlock`, `defineModule`,
`defineMigration`, and `runMigrations`. Ready for update_13 (hero
module) to consume.

## For the next session

`@modules-fm/module-kit` is the single import source for module
authors. Future modules (`packages/modules/src/<slug>/index.ts`)
write:

```ts
import {
  defineModule, defineBlock,
  moduleProcedure, publicTenantProcedure,
  defineMigration, runMigrations,
  type Manifest, type ModuleExport, type BlockDef,
} from '@modules-fm/module-kit';
```

They should never reach into `@modules-fm/orpc` or
`@modules-fm/tenant` directly. If they need to, that's a signal
the kit is missing a re-export — add it here rather than
bypassing the kit in the module.

Update_13 owns:

- `packages/modules/` package shell — registry, routers barrel,
  schemas barrel, mount-paths (generated, initially empty),
  subpath exports.
- `packages/modules/src/hero/` — the first block-only module
  (manifest, block schema, Render, Editor, entry).
- Registering hero in `MODULE_REGISTRY`.
- A `scripts/sync.ts` for `pnpm modules:sync` that upserts the
  catalog row and regenerates `mount-paths.ts`.
- First real exercise of the kit's type-flow end-to-end.

Two ground rules to carry forward into update_13:

1. **Modules import only from `@modules-fm/module-kit`.** If the
   kit is missing something a module needs, the fix is to add
   the re-export to the kit — never let a module reach into
   `@modules-fm/orpc` / `@modules-fm/tenant` directly. This
   keeps the kit the single adaptation point if either upstream
   package changes.

2. **Migration chains are heterogeneous.** When defining
   migrations, use `defineMigration<TFrom, TTo>` per step so the
   `migrate` body typechecks. The `runMigrations` parameter
   accepts any combination. Each step's `from` must equal the
   previous step's `to`; gaps throw at runtime.
