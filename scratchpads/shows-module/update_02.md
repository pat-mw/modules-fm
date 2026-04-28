# update_02 — Commit 1: appRouter wiring foundation

## Goal

Replace today's hard-coded `RPCHandler(coreRouter)` and per-app
`RouterClient<CoreRouter>` typing with composition-aware equivalents,
so module-contributed routers can plug into `/api/orpc` without
touching the orpc package per module. Land the new
`@modules-fm/router` package the user asked for.

## What changed

- **`packages/router/`** (new package) — depends on `@modules-fm/orpc`
  and `@modules-fm/modules`. Single file `src/index.ts` exports
  `appRouter` and `AppRouter` by spreading `coreRouter` with
  `{ modules: moduleRouters }`. This package sits above both orpc
  and modules in the dep graph; nothing pulls back on it. Future apps
  (preview, mobile companion) consume the same composed shape from
  here.
- **`packages/orpc/src/server/handler.ts`** — added
  `createRequestHandler<TRouter>(router)` factory. Returns a fetch
  handler bound to whatever router is passed in. Existing
  `handleRequest` (bound to `coreRouter`) preserved for back-compat —
  no callers needed to change.
- **`packages/orpc/src/client/server.ts`** — added
  `createRouterServerCaller<TRouter extends AnyRouter>(router, headers)`
  factory mirroring the request handler. Existing `createServerCaller`
  preserved unchanged. The 16 call sites that already use it touch
  only core procedures and stay on the simpler signature.
- **`apps/web/app/api/orpc/[[...orpc]]/route.ts`** — switched to
  `createRequestHandler(appRouter)` from `@modules-fm/router`.
- **`apps/web/app/orpc.ts`** — retyped client as
  `RouterClient<AppRouter>` (was `RouterClient<CoreRouter>`). Same
  RPCLink construction, no second client instance.
- **`apps/web/next.config.ts`** — added `@modules-fm/router` to
  `transpilePackages`.
- **`apps/web/package.json`** — added `@modules-fm/router` workspace
  dep.
- **`pnpm-lock.yaml`** — regenerated.

## Decisions made (as executed)

1. **Composition lives in `@modules-fm/router`, not `apps/web`**, per
   user redirect. Tried first to put `appRouter` inside
   `@modules-fm/orpc/app-router.ts` directly (the most centralised
   answer), but turbo refuses the cycle:
   ```
   Cyclic dependency: @modules-fm/orpc#build → @modules-fm/modules#build
                       → @modules-fm/module-kit#build → @modules-fm/orpc#build
   ```
   The cycle is fundamental — `module-kit/procedures.ts:24-27`
   re-exports `moduleProcedure` / `publicTenantProcedure` at runtime
   from orpc, modules consume that, so adding an `orpc → modules`
   edge closes the loop. The new `@modules-fm/router` package sits
   above the cycle (depends on both), giving us a single composed
   router shape exposed from one place that isn't `apps/web`.

2. **Factory pattern over a single hard-coded router** in the orpc
   server / client/server modules. New factories take the router as
   a parameter; existing exports stay bound to coreRouter. Two
   reasons:
   - Existing callers (16 call sites of `createServerCaller`) only
     reach core procedures. Migrating all of them to a `apps/web`-
     local helper would double the diff for no functional gain.
   - The handler/caller code in orpc is identical regardless of
     which router it's instantiated with — exposing the factory
     keeps that one place authoritative.

3. **`AnyRouter` constraint on the caller factory.** The first
   draft used `<TRouter>` unbounded with a cast on `router as never`,
   which made `InferRouterInitialContext<T>` resolve to `never` and
   broke the `BaseContext` parameter shape. Constraining to
   `AnyRouter` flows the Builder's context type through; the local
   `as never` only covers the options arg.

4. **Symlink `.env.local` from worktree root** — discovered during
   verification: `apps/web/.env.local` is a symlink to
   `../../.env.local` which resolves to the *worktree* root, not the
   actual repo root. The worktree root had no symlink → next dev
   booted but threw "Invalid environment variables". One-time fix:
   `ln -sf /Users/patmw/dev/modules-fm/.env.local
   <worktree>/.env.local`. Documented in `update_01.md` pre-flight.

## Verification (in-session)

- `pnpm typecheck` — 12/12 green (was 11/11 before adding the new
  `@modules-fm/router` package).
- `pnpm modules:check-mount-paths` and `check-vercel-json` — both
  green (no module-graph changes yet).
- `pnpm dev` (preview server) — boots clean.
- `curl -X POST localhost:3000/api/orpc/health/ping` →
  `{"json":{"ok":true}}` (the new factory wires the appRouter
  through end-to-end).
- `curl -X POST localhost:3000/api/orpc/health/now` →
  `{"json":{"now":"...","uptimeSeconds":N,"nodeVersion":"v25.x"}}`.
- `curl http://demo.localhost:3000/` → seeded hero block HTML
  rendered, confirming local Supabase is the data source.
- `curl http://localhost:3000/login` → 200 (auth route still
  reachable through the platform host).

## Decisions explicitly NOT made

- Whether to migrate the existing 16 `createServerCaller` callers
  to the new `createRouterServerCaller(appRouter, …)` factory. None
  of them touch module surfaces today; deferred.
- Whether to deprecate `handleRequest` and `createServerCaller`.
  Not yet — keeping them lets next sessions migrate gradually.

## Open questions / blockers

None.

## State

complete — ready to commit and proceed to commit 2 (provider
rename + dashboard-layout mount).

## For the next session

Read this update + `update_01.md`. Commit 2 renames
`packages/module-kit/src/editor-context.tsx` →
`packages/module-kit/src/orpc-context.tsx` (with renamed exports
`ModuleOrpcProvider` / `useModuleOrpc()` etc.), removes the
inspector's local `<EditorOrpcProvider>` wrap, and mounts the new
provider once at `apps/web/app/(platform)/dashboard/layout.tsx`.
The `links` module's link-tree Editor needs its import updated
(`useEditorOrpc` → `useModuleOrpc`). Verify the page builder
inspector still renders Editors after the move.
