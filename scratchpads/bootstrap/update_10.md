# update_10 — `packages/orpc` (context + procedures + core routers + handler + clients)

## Goal

Land the RPC contract layer: a context builder that ties together the
four previous packages (`db`, `auth`, `tenant`, `env`), the full
procedure ladder, typechecked-but-stubbed versions of the nine core
routers, a fetch-adapter handler for the Next API route, and both
client variants (server-side RSC caller + TanStack Query factory).

This is the biggest package in the plan. Nothing downstream (apps/web,
modules) is wired yet, so the goal is a *typechecked skeleton* — every
procedure defined with its input/output Zod schema, real DB calls where
`@modules-fm/db/queries` already has helpers, and `NOT_IMPLEMENTED`
stubs (throwing `ORPCError('NOT_IMPLEMENTED')`) for the mutations whose
implementation depends on work in later updates. Reviewable now,
fillable as each consumer lands.

## What changed

- `packages/orpc/package.json` — subpath exports for every consumer
  surface: `.`, `./context`, `./procedures`, `./router-core`,
  `./server`, `./client/server`, `./client/react`. Runtime deps:
  `@orpc/server@^1.13.14`, `@orpc/client@^1.13.14`,
  `@orpc/tanstack-query@^1.13.14`, `@tanstack/react-query@^5.60`,
  `drizzle-orm@^0.38`, `zod@^3.23`, and workspace packages `db`,
  `auth`, `tenant`, `env`. Peer deps: `next@^15`, React 19. Dev deps:
  workspace tsconfig, `@types/node`, `@types/react`, `next`.
- `packages/orpc/tsconfig.json` — extends `base.json`, overrides to
  `Bundler` resolution + `ESNext` module (same pattern `tenant` and
  `db` use — `@orpc/server/fetch` and `next` want bundler-style
  conditional exports). `jsx: "preserve"`, `lib: ES2022 + DOM` for the
  `Request`/`Response`/`Headers` globals. `noEmit: true` (source-only
  package, consumers transpile).
- `src/context.ts` — `BaseContext = { user, db, headers }` plus
  three extras types (`TenantContextExtras`, `PlatformAdminContextExtras`,
  `ModuleContextExtras`). Intentionally doesn't fetch the user in
  `buildContext` — that's deferred to `authedProcedure` so public
  endpoints don't pay the Supabase round-trip.
- `src/errors.ts` — re-exports `ORPCError`, `isDefinedError`, `safe`
  from `@orpc/client`, plus six code-specific factories
  (`notImplemented`, `unauthorized`, `forbidden`, `notFound`,
  `badRequest`, `conflict`) so call sites don't hand-roll error codes.
- `src/procedures.ts` — the full ladder:
  - `publicProcedure = os.$context<BaseContext>()`
  - `authedProcedure` — calls `createServerSupabaseClient().auth.getUser()`
    (authoritative, verifies the JWT), throws `UNAUTHORIZED` on null,
    puts `AuthUser` on ctx
  - `tenantProcedure` — reads `x-tenant-id` header, checks
    `tenant_members` for `(tenantId, userId)`, loads the `tenants`
    row, puts `tenant` + `member` + `getTenantModule` on ctx
  - `platformAdminProcedure` — reads `profiles.isPlatformAdmin`,
    throws `FORBIDDEN` otherwise, puts `adminProfile` on ctx
  - `moduleProcedure(slug)` — factory that extends `tenantProcedure`
    with a `tenant_modules` check for the slug; puts `moduleSlug`,
    `moduleSettings`, `modulePinnedVersion` on ctx
  - `publicTenantProcedure` — no auth; resolves tenant from the
    `Host` header via `@modules-fm/tenant.resolveTenant`; puts
    `tenant` + `getTenantModule` on ctx (no `member`)
- `src/routers/auth.ts` — `me` (nullable) + `whoami` (includes
  `isPlatformAdmin` + `displayName`). Dynamic-imports the auth and
  db schema modules inside the handlers so the top-level ESM graph
  stays narrow — the procedures are called only when the route is hit.
- `src/routers/tenants.ts` — `listMine` (real; joins `tenantMembers` to
  `tenants`), `get` (real; returns the context-scoped tenant + role),
  `create` (real; inserts tenant + owner member row, slug-collision
  → `CONFLICT`). `update`, `suspend`, `restore` are `NOT_IMPLEMENTED`
  — owner-vs-editor permissions are a later concern.
- `src/routers/members.ts` — `list` (real; tenant-scoped with profile
  join). `invite` / `updateRole` / `remove` stubbed. Uses
  `memberRole.enumValues` for the role enum so the Zod schema stays
  in sync with the DB.
- `src/routers/pages.ts` — `list` (real), `get` (real; uses
  `getPageWithBlocks` from `@modules-fm/db/queries`). `create`,
  `update`, `publish`, `unpublish`, `delete` stubbed. `statuses`
  procedure returns the enum for UI dropdowns.
- `src/routers/pageBlocks.ts` — `listForPage` (real; does a tenant
  scope-check on the page before returning blocks). `upsert`,
  `reorder`, `remove` stubbed.
- `src/routers/tenantModules.ts` — `list` (real; joins
  `tenantModules` to `modules` catalog rows). `enable`, `disable`,
  `updateSettings` stubbed. The stubs reference the required
  `revalidateTag` calls in their `NOT_IMPLEMENTED` messages so the
  follow-up work knows what's needed.
- `src/routers/domains.ts` — `list` (real). `add`, `verify`, `remove`,
  `setPrimary` stubbed — all depend on `@modules-fm/domains`
  (update_14).
- `src/routers/assets.ts` — `list` (real). `signUpload`, `register`,
  `delete` stubbed.
- `src/routers/admin.ts` — `listTenants` (real, with optional status
  filter), `listModules` (real), `enums` (real; surfaces both status
  enums). `publishModule`, `deprecateModule`, `suspendTenant` stubbed.
  All gate on `platformAdminProcedure`.
- `src/router-core.ts` — composes the nine routers into `coreRouter`
  (a plain object; `apps/web` spreads it into the root router with
  module routers added alongside). Exports `CoreRouter` type.
- `src/server/handler.ts` — `handleRequest(request)` wraps `RPCHandler`
  from `@orpc/server/fetch`, calls `buildContext({ headers })` per
  request, replies with 404 if the handler didn't match. Ready for
  `apps/web/app/api/orpc/[[...orpc]]/route.ts` to re-export as
  `GET = handleRequest; POST = handleRequest`.
- `src/client/server.ts` — `createServerCaller(headers)` wraps
  `createRouterClient` from `@orpc/server`. In-process caller for
  RSCs / server actions (no HTTP round-trip). Documented as
  per-request (never cache).
- `src/client/react.ts` — `createORPCReactClient({ url?, headers?, fetch? })`
  builds an `RPCLink` over fetch and returns `{ client, utils, link }`.
  `utils = createTanstackQueryUtils(client)` gives the TanStack Query
  option factories. The QueryClient itself stays in apps/web.
- `src/index.ts` — barrel re-exporting the procedure factories,
  context types, `coreRouter` + `CoreRouter` type, and error helpers.

## Verification

| Check | Result |
|-------|--------|
| `pnpm install` at repo root | clean; 11 workspace projects |
| `pnpm --filter @modules-fm/orpc typecheck` | pass (0 errors) |
| `pnpm typecheck` (turbo) | 7/7 pass (env, db, tenant, ui, auth, orpc cached/fresh) |
| `pnpm build` | 1/1 pass (ui-smoke cached) |
| `pnpm lint` | no lint tasks defined (same as pre-update) |

## Decisions made

- **Tenant identity via `x-tenant-id` header, not input.** Two clean
  paths in:
    - `tenantProcedure` / `moduleProcedure` → `x-tenant-id` header
      set by the authenticated caller.
    - `publicTenantProcedure` → `Host` header resolved via
      `resolveTenant`.
  Alternative was requiring every tenant-scoped procedure's input
  to include `tenantId: z.string().uuid()`, with a middleware
  `mapInput` extracting it. The header approach keeps the input
  schema focused on the actual business fields of each procedure,
  and per architecture.md §13 "never trust a client-supplied tenant
  id" — a header controlled by the Next RSC/server-action caller is
  the right shape for the authenticated case.
- **`authedProcedure` fetches the user, `buildContext` doesn't.**
  Public procedures that run on tenant microsites shouldn't pay a
  Supabase round-trip per request. Middleware-level fetch means the
  cost is paid only by procedures that actually need the user.
- **`me` vs `whoami` split.** `auth.me` is nullable and public so
  unauthenticated pages can still call it cheaply; `auth.whoami` is
  authed and includes `isPlatformAdmin` + display name. Avoids
  forcing the dashboard shell to handle a 401 just to read the
  current user, and avoids exposing the platform-admin flag through
  a public endpoint.
- **Stubs throw `NOT_IMPLEMENTED`, don't return fake data.** If a
  caller accidentally ships with a wired-but-fake procedure, the
  error is loud and immediate. A fake return would silently hide
  the gap until a user hit it in production.
- **Core routers as plain objects, not `router(...)` helper calls.**
  oRPC supports both; plain objects compose cleanly with module
  routers at the app layer (`{ ...coreRouter, modules: moduleRouters }`).
  The architecture spec's code snippets use the same pattern.
- **`drizzle-orm` explicit in deps.** Indirect via `@modules-fm/db`
  works at runtime, but importing `eq`, `and`, `asc` directly from
  `drizzle-orm` in the routers needs the types in the resolution tree.
  pnpm's strict hoisting means the sibling dep isn't visible by
  default. Adding `drizzle-orm` to orpc's deps keeps typechecking
  predictable.
- **Dynamic-imported `@modules-fm/auth/server` in `auth.me`.**
  `authedProcedure`'s middleware already dynamically-imports it
  (well, statically imports in procedures.ts). For the `me`
  handler, dynamic import keeps the import graph symmetric with
  how it was used before and avoids a second top-level dep edge
  just for the nullable case. (`whoami` uses `authedProcedure`
  which already brings the import in.)
- **`createORPCReactClient` exposes `{ client, utils, link }`.**
  Apps likely want all three: `utils` for `useQuery` / `useMutation`
  options, `client` for direct calls outside Query, `link` for
  interceptors. Returning them separately keeps the API tiny but
  flexible.
- **The React client's `client` type is erased to `unknown` and
  re-cast.** oRPC's client inference expects the full `Router` type
  as the generic; since `CoreRouter` is the server shape and the
  router may include workspace deps that don't resolve cleanly
  through type-only chains, the safer move is to let the app layer
  pin the type when it creates its own wrapper. This is an
  intentional affordance — apps/web's own `api.ts` will declare
  the final `InferRouterClient<AppRouter>` type.

## Open questions / blockers

- **No runtime exercise yet.** `packages/orpc` is source-only. Real
  exercise comes when `apps/web` (update_11) mounts the fetch
  handler. If a procedure's Zod schema has a shape bug, that's
  where it surfaces.
- **`handle_new_user` trigger still not landed.** Carries forward
  from update_06 / update_08. The `auth.whoami` procedure assumes a
  `profiles` row exists for the current user; when a real signup
  happens in update_11's smoke test, it'll 404 on the profile
  lookup. Landing the trigger as part of update_11 is the likely
  forcing function.
- **oRPC React client's exact inference shape.** `createORPCClient`
  + `createTanstackQueryUtils` are both inference-driven, and
  their types are evolving across minor versions. The current
  implementation casts through `unknown`, which typechecks but
  means the app layer does the final type-pinning. When `apps/web`
  wires it up and adds a typed wrapper (`api.ts`), any
  ergonomic rough edges surface there, not in this package.
- **`x-tenant-id` header plumbing on the browser.** The React client
  accepts `headers` as a function or object; apps/web's auth
  provider + "current tenant" context will supply it at call time.
  Documented in the `createORPCReactClient` JSDoc.
- **Input validation for stubs.** Stub procedures still define their
  Zod input schemas, so their 400s on bad input are real even while
  the handler is `NOT_IMPLEMENTED`. When the implementation lands,
  the input contract doesn't have to change.

## Follow-up: `health` router + end-to-end smoke in apps/ui-smoke

After the initial land, added a `health` router and used `apps/ui-smoke`
to exercise both clients end-to-end. This caught real issues only a
runtime smoke can catch.

### What changed

- `packages/orpc/src/routers/health.ts` — new router with three public
  procedures: `ping` (no input, returns `{ ok: true }`), `echo`
  (takes `{ message }`, returns message + server timestamp), `now`
  (no input, returns `{ now, uptimeSeconds, nodeVersion }`). Gated
  on `publicProcedure` — no DB, no auth, no tenant resolution, so
  the probe stays useful when any of those are misconfigured.
- `packages/orpc/src/router-core.ts` — `health` added first in the
  `coreRouter` object.
- `packages/orpc/src/client/react.ts` — refactored factory so type
  inference actually flows to consumers. Changed `client` and
  `utils` from `as`-casts to annotated declarations and pinned the
  return type explicitly. Without this, `utils.health.echo.mutationOptions()`
  typed its `mutate` input as `void` and `ping.data` as `unknown`
  — the IDE surfaced these errors even though `pnpm typecheck`
  passed (generic defaults + `as`-casts combined with TS's
  contextual-type resolution).
- `apps/ui-smoke/` — full end-to-end wiring:
  - `app/api/orpc/[[...orpc]]/route.ts` — re-exports
    `handleRequest` from `@modules-fm/orpc/server` as `GET`/`POST`/`HEAD`.
  - `app/api.ts` — module-level `createORPCReactClient<CoreRouter>`.
    URL is computed from `window.location.origin` because oRPC's
    `RPCLink` does `new URL(url)` under the hood, and WHATWG URL
    rejects bare paths.
  - `app/providers.tsx` — TanStack `QueryClientProvider` in a
    `useState` lazy init so cache is per-browser-tab.
  - `app/layout.tsx` — wraps `children` with `<Providers>`.
  - `app/orpc-smoke/ServerCallerProbe.tsx` — RSC calling
    `createServerCaller(headers()).health.now()` + `.echo()`. Proves
    in-process caller works.
  - `app/orpc-smoke/ReactClientProbe.tsx` — `'use client'` component
    using `useQuery(utils.health.ping.queryOptions())` +
    `useMutation(utils.health.echo.mutationOptions())`. Proves the
    HTTP round-trip + TanStack wiring work.
  - `app/UiPrimitivesDemo.tsx` — extracted from the old client-only
    `page.tsx` so the new `page.tsx` can be an RSC (required for
    the server caller probe).
  - `app/page.tsx` — RSC that renders both probes + the UI demo.
  - `next.config.ts` — added workspace packages to
    `transpilePackages`: `@modules-fm/auth`, `@modules-fm/db`,
    `@modules-fm/env`, `@modules-fm/orpc`, `@modules-fm/tenant`.
    Without this, Turbopack doesn't pre-compile them and chokes
    on TS source.
  - `package.json` — added deps (`@modules-fm/orpc`,
    `@tanstack/react-query`) and a `predev` script that symlinks
    `apps/ui-smoke/.env.local` → `../../.env.local` if missing,
    so fresh clones pick up the root env file without manual setup.

### Verification

- **`createServerCaller` (in-process RSC):** `health.now` rendered
  with a real timestamp + `uptimeSeconds` + `nodeVersion`.
  `health.echo` round-tripped `"hello from RSC"` with a
  server-generated `receivedAt`.
- **`createORPCReactClient` (HTTP):** `useQuery` on `health.ping`
  rendered `{"ok":true}` after first mount. `useMutation` on
  `health.echo` round-tripped the input with server timestamp.
  Observed in the browser console: `POST /api/orpc/health/ping 200`,
  `POST /api/orpc/health/echo 200`.
- **Type flow:** `ping.data` is typed `{ ok: true }`;
  `echo.mutate({ message })` accepts `{ message: string }`;
  `echo.data.receivedAt` is `string`. IDE errors previously showing
  `'unknown' is not assignable to ReactNode` are gone after the
  factory-inference fix.
- **Full turbo:** `pnpm typecheck` 7/7 pass, `pnpm build` green.

### Decisions made (follow-up)

- **Health probe uses `publicProcedure`, not a new dedicated tier.**
  Tempting to add `pingProcedure` with its own no-op middleware,
  but the simplicity of reusing `publicProcedure` matches the
  stated goal — anything above basic fetch/routing on the probe
  path is a liability, not a feature.
- **Fixed inference via annotation, not `as`-cast.** `const client
  = createORPCClient(link) as RouterClient<TRouter>` leaves
  `createTanstackQueryUtils(client)`'s inference loosely bound
  (TS doesn't propagate the assertion into subsequent generic
  inferences predictably). Annotated form `const client:
  RouterClient<TRouter> = ...` gives TS a contextual hint during
  `createORPCClient`'s own inference, which then propagates
  cleanly. Committed with an inline comment in `react.ts`
  explaining why — this is the kind of footgun next time we upgrade
  oRPC the comment will save an hour.
- **`app/api.ts` computes the URL dynamically.** `url: '/api/orpc'`
  fails because oRPC's `RPCLink` does `new URL(url)` and WHATWG
  URL rejects bare paths. Computing from `window.location.origin`
  on the client side keeps the wiring origin-agnostic (works on
  any host + port).
- **Transpile workspace packages.** `transpilePackages` is the Next
  way to say "these are TypeScript workspace deps, compile them
  into my bundle". Without this, Turbopack sees TS source in
  `node_modules` (via pnpm's virtual-store symlinks) and doesn't
  know to compile it.
- **Symlink `.env.local` via `predev`.** Next doesn't traverse up for
  `.env.local`; `@next/env`'s `loadEnvConfig` in `next.config.ts`
  works for the config process but not for Turbopack workers that
  compile RSC. A per-app symlink is the simplest, portable thing
  that matches Next's default env loader. macOS/Linux-only for
  now; when the team includes Windows devs, swap for a
  `dotenv-cli` wrapper.

### State

complete — 7/7 typecheck pass, build green, both clients verified
end-to-end in `apps/ui-smoke`. Ready for update_11 (`apps/web`) to
mount the fetch handler and wire the same clients.

## Follow-up 2: adopt the canonical oRPC Next.js pattern + CI env wiring

After landing the first smoke test, two issues surfaced: CI build
failed on env validation, and the user's IDE showed type errors on
`orpc.health.ping.queryOptions()` even though `tsc --noEmit` passed
and runtime worked. Resolved both by going directly to the oRPC team's
own Next.js reference implementation
(`unnoq/orpc/playgrounds/next/src/lib/orpc.ts`) and copying its
structure verbatim.

### What changed (second follow-up)

- **`apps/ui-smoke/app/orpc.ts` (new)** — mirrors the playground file
  verbatim, adapted only for our `/api/orpc` route prefix and our
  router type source (`CoreRouter` from `@modules-fm/orpc` instead of
  local `@/routers`). Replaces the earlier `app/api.ts` — the
  canonical pattern has the client instance live in the app, not a
  shared package, because URL + SSR optimization are per-app
  concerns.
- **`apps/ui-smoke/package.json`** — re-adds `@orpc/client`,
  `@orpc/server`, `@orpc/tanstack-query` as direct deps so types
  resolve in the app's own node_modules tree (which is what tsserver
  walks for IDE inference).
- **`packages/orpc/src/client/react.ts`** — collapsed from ~130 lines
  of factory helpers down to a type-only re-export of `CoreRouter`
  plus a docstring showing the canonical pattern apps should copy.
  The factory helpers were what confused tsserver's generic
  unwinding; removing them eliminated the ambiguity.
- **`.github/workflows/ci.yml`** — supplies CI-only placeholder env
  values on the Build step (Next's "Collect page data" phase imports
  the oRPC handler, which transitively imports `@modules-fm/env`'s
  Zod validators, which require the env present even at build time
  since the runner has no `.env.local`).
- **`turbo.json`** — adds `globalPassThroughEnv` for `NEXT_PUBLIC_*`,
  `DATABASE_URL`, `SUPABASE_SECRET_KEY`, `VERCEL_*`, `DEV_STUB_VERCEL`.
  Without this, turbo's default env allowlist (`NODE_ENV` only)
  stripped the env vars the CI workflow set before they reached
  `next build`.

### IDE investigation (the long one)

Three rounds of attempts didn't resolve the IDE errors:

1. **Strengthen inference in the factory** (`as RouterClient<TRouter>`
   → annotation form, explicit return type) — CLI passed, IDE still
   broken.
2. **Wire client inline in `app/api.ts`** — CLI passed, IDE still
   broken.
3. **Move factory back into `@modules-fm/orpc/client/react`** as
   `createRPCLink` / `createApi` / `createApiUtils` with explicit
   return types — CLI passed, IDE still broken.

Each iteration the CLI reported 0 errors and the runtime worked in
the browser, but the IDE showed `ping.data: unknown`, `echo.mutate`
input typed `void`, etc.

**The pivot:** a diagnostic type-probe file in the smoke app showed
`orpc.health.ping` typed correctly as
`ProcedureUtils<Record<never, never>, unknown, { ok: true }, Error>`
in a hover tooltip — while the same file's error output said the
types were wrong. Hover and error output disagreed in the same
file, which is only possible if VS Code is using two different
TypeScript processes (e.g. workspace TS 5.9.3 for hover, bundled
TS <5.4 for checking). `NoInfer<T>` in oRPC's `queryOptions` return
type is a TS 5.4+ feature — older TS misresolves it to the
method-level generic names (`U`, `TOutput`, etc.), breaking
downstream inference.

**Resolution:** in VS Code, `TypeScript: Select TypeScript Version`
→ Use Workspace Version (plus a `Developer: Reload Window` to
fully restart tsserver). After that, hover on `ping.data` in
`ReactClientProbe.tsx` returns `{ ok: true } | undefined` as
expected. Documented this in the open questions below for the
next session — if the same pattern appears when apps/web lands in
update_11, first thing to check is TS version.

### Decisions made (second follow-up)

- **Canonical pattern lives in the app, not the shared package.**
  The oRPC team puts `lib/orpc.ts` in each app because URL + SSR
  optimization (`declare global { var $client }`) are per-app
  concerns. Matching that structure means apps that read the oRPC
  docs can copy-paste the code and have it work unmodified. The
  shared `@modules-fm/orpc` package owns the router type
  (`CoreRouter`), the procedure factories, and the fetch handler;
  each app owns its own client *instance*.
- **CI env placeholders instead of `skipValidation`.** Adding a
  `skipValidation: process.env.SKIP_ENV_VALIDATION === 'true'`
  escape hatch to `@modules-fm/env` would work, but weakens the
  validator's guarantees in the long run (anything that sets that
  flag bypasses validation entirely). Supplying shape-valid
  placeholder values at the CI boundary exercises the exact same
  validation path production uses, catching schema regressions.
- **`globalPassThroughEnv` with an explicit allowlist.** Listing
  each variable makes what CI and dev share explicit; the
  alternative (`passThroughEnv: ["*"]`) would work but hides which
  vars matter to the build.
- **Don't commit `.vscode/settings.json`.** The IDE fix is per-user
  (pick the workspace TS version once), and `.vscode/` is already in
  `.gitignore` as a team convention. Documenting the fix in this
  scratchpad is enough.

### Open questions / blockers (second follow-up)

- **VS Code TS version needs to be workspace-pinned** for IDE
  inference to match CLI on deeply-generic oRPC types. Anyone
  opening this repo fresh in VS Code should run
  `TypeScript: Select TypeScript Version` → Use Workspace Version
  once. Consider revisiting whether we should commit
  `.vscode/settings.json` when more contributors join.
- **The `.env.local` symlink in apps/ui-smoke is fragile on Windows.**
  `predev` creates a symlink, which needs admin rights on Windows.
  Non-blocking until we have a Windows contributor.

### State

complete — 7/7 typecheck pass, build green, CI passing, IDE
inference verified (`ping.data: { ok: true } | undefined`), both
clients round-trip confirmed in the browser.

## State

complete — 7/7 typecheck pass, build green, CI pass. Ready for
update_11 (`apps/web`) to mount the fetch handler and wire the
server/react clients.

## For the next session

`packages/orpc` gives apps four entry points:

```ts
// 1. Mount the API route (apps/web/app/api/orpc/[[...orpc]]/route.ts):
import { handleRequest } from '@modules-fm/orpc/server';
export const GET  = handleRequest;
export const POST = handleRequest;

// 2. Direct in-process caller in RSCs / server actions:
import { headers } from 'next/headers';
import { createServerCaller } from '@modules-fm/orpc/client/server';
const caller = await createServerCaller(await headers());
const me = await caller.auth.me();

// 3. React-Query client in 'use client' components:
import { createORPCReactClient } from '@modules-fm/orpc/client/react';
export const { client: api, utils } = createORPCReactClient({
  url: '/api/orpc',
  headers: () => ({ 'x-tenant-id': currentTenantId }),
});

// 4. Module-kit re-exports (when update_12 ships):
import { moduleProcedure, publicTenantProcedure } from '@modules-fm/module-kit';
```

Update_11 owns:
- `apps/web` App Router skeleton
- `middleware.ts` (uses `@modules-fm/tenant/host`)
- `/auth/callback` + `/auth/reset-password/confirm` routes
- Supabase cookie-refresh middleware
- `handle_new_user` DB trigger (via `packages/db` migration) — the
  first real signup will need it

Everything in this package is stable contract now; update_11 is
pure consumption + the dashboard shell.
