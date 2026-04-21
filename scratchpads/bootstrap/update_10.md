# update_10 — `packages/orpc` (context + procedures + core routers + handler + clients)

## Goal

Land the RPC contract layer: a context builder that ties together the
four previous packages (`db`, `auth`, `tenant`, `env`), the full
procedure ladder, stub-but-typed versions of the nine core routers, a
fetch-adapter handler for the Next API route, and both client variants
(server-side RSC caller + React-Query hooks).

This is the biggest package in the plan. Nothing downstream (apps/web,
modules) is wired yet, so the goal is a *typechecked skeleton* — every
procedure is defined with its input/output Zod schema, the DB calls are
written where helpers already exist in `@modules-fm/db/queries`, and
TODO-tagged stubs (throwing `NOT_IMPLEMENTED`) stand in where a query
helper will be added in a later update. This keeps review size sane and
lets `apps/web` (update_11) pull a stable import surface.

## Planned file tree

```
packages/orpc/
├── src/
│   ├── context.ts              # buildContext({ headers }) → Context
│   ├── errors.ts               # ORPCError helpers
│   ├── procedures.ts           # publicProcedure, authedProcedure,
│   │                           # tenantProcedure, platformAdminProcedure,
│   │                           # moduleProcedure(slug), publicTenantProcedure
│   ├── router-core.ts          # barrel of the 9 routers below
│   ├── routers/
│   │   ├── auth.ts             # me, signOut (server-action surface)
│   │   ├── tenants.ts          # list (mine), get, create, update, suspend/restore
│   │   ├── members.ts          # list, invite, updateRole, remove
│   │   ├── pages.ts            # list, get, create, update, publish, unpublish, delete
│   │   ├── pageBlocks.ts       # listForPage, upsert, reorder, remove
│   │   ├── tenantModules.ts    # list, enable, disable, updateSettings
│   │   ├── domains.ts          # list, add, verify, remove, setPrimary
│   │   ├── assets.ts           # list, signUpload, register, delete
│   │   └── admin.ts            # listTenants, listModules, publishModule,
│   │                           # deprecateModule, suspendTenant
│   ├── server/
│   │   └── handler.ts          # createFetchHandler(req) — Next route adapter
│   ├── client/
│   │   ├── server.ts           # createServerCaller() — RSC/server-action use
│   │   └── react.ts            # createORPCReactClient() — tanstack-query
│   └── index.ts                # source-of-truth barrel (types + appRouter)
├── package.json
└── tsconfig.json
```

## Plan

### 1. `context.ts`

```ts
type Context = {
  user: User | null;           // from @modules-fm/auth/server getUser()
  db: typeof db;               // from @modules-fm/db
  headers: Headers;             // original request headers
  tenant?: ResolvedTenant;      // set by tenantProcedure / publicTenantProcedure
  getTenantModule?: (slug: string) => Promise<ModuleSettings | null>;
};

export async function buildContext({ headers }: { headers: Headers }): Promise<BaseContext>;
```

`BaseContext` is everything except `tenant` / `getTenantModule` — those
are added by procedure middleware later. Middleware extends the ctx
via oRPC's type-level merge, no runtime branding needed.

### 2. `procedures.ts` — the 6-procedure ladder

Use `os.$context<BaseContext>()` as the root builder, then chain
`.use(middleware)` to produce each procedure. oRPC's types merge ctx
additions automatically.

- `publicProcedure` — identity `os.$context<BaseContext>()`
- `authedProcedure = publicProcedure.use(authMw)` — reads `ctx.user`,
  throws `UNAUTHORIZED` on null
- `tenantProcedure = authedProcedure.use(tenantMemberMw)` — takes a
  `tenantId` from input OR header; verifies membership in
  `tenant_members`; puts the resolved tenant row + role on ctx
- `platformAdminProcedure = authedProcedure.use(platformAdminMw)` —
  `profiles.isPlatformAdmin === true`
- `moduleProcedure(slug) = tenantProcedure.use(moduleEnabledMw(slug))` —
  asserts a `tenant_modules` row exists for this slug; puts the
  `settings` on ctx as `moduleSettings`
- `publicTenantProcedure = publicProcedure.use(publicTenantMw)` —
  resolves tenant from `Host` header via `@modules-fm/tenant`
  `resolveTenant`; no auth; used by site-visitor procedures

Errors all funnel through `@orpc/client`'s `ORPCError` with a small
`errors.ts` wrapper that sets standard codes (`UNAUTHORIZED`,
`FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `BAD_REQUEST`, `NOT_IMPLEMENTED`).

### 3. Core routers

Each router is a plain object of procedures. Where a DB query helper
already exists (tenant resolution, page loading) we call it. Where it
doesn't, the procedure is defined with input/output schemas and
throws `NOT_IMPLEMENTED` with a comment pointing at the query helper
that should be added. Reviewable now, fillable later by whoever lands
the consumer.

Concretely:

| Router         | Procedures (names)                                                          | Backed now? |
|----------------|-----------------------------------------------------------------------------|-------------|
| `auth`         | `me`, `signOut`                                                             | yes (auth pkg) |
| `tenants`      | `listMine`, `get`, `create`, `update`, `suspend`, `restore`                 | stubs; `get` partial |
| `members`      | `list`, `invite`, `updateRole`, `remove`                                    | stubs |
| `pages`        | `list`, `get`, `create`, `update`, `publish`, `unpublish`, `delete`         | `get` partial (uses getPageWithBlocks) |
| `pageBlocks`   | `listForPage`, `upsert`, `reorder`, `remove`                                | stubs |
| `tenantModules`| `list`, `enable`, `disable`, `updateSettings`                               | stubs |
| `domains`      | `list`, `add`, `verify`, `remove`, `setPrimary`                             | stubs (domains pkg owns real impl in update_14) |
| `assets`       | `list`, `signUpload`, `register`, `delete`                                  | stubs |
| `admin`        | `listTenants`, `listModules`, `publishModule`, `deprecateModule`, `suspendTenant` | stubs |

The `coreRouter` barrel is a plain object `{ auth, tenants, members, … }`
that `apps/web`'s root router can spread + add module routers to.

### 4. `server/handler.ts`

```ts
import { RPCHandler } from '@orpc/server/fetch';
import { appRouter } from '../index';
import { buildContext } from '../context';

const handler = new RPCHandler(appRouter);

export async function handleRequest(request: Request) {
  const { matched, response } = await handler.handle(request, {
    prefix: '/api/orpc',
    context: await buildContext({ headers: request.headers }),
  });
  return matched ? response : new Response('Not found', { status: 404 });
}
```

This is imported by `apps/web/app/api/orpc/[[...orpc]]/route.ts` in
update_11 with `export const GET = handleRequest; export const POST = handleRequest;`.

### 5. Client helpers

- `client/server.ts` — exports `createServerCaller(headers)` that wraps
  the router with a `buildContext`-produced ctx and returns a
  flat-call-shaped caller. Used from RSCs / server actions to invoke
  procedures without going through the HTTP boundary.
- `client/react.ts` — exports `createORPCReactClient(url)` that builds a
  `@orpc/client/fetch` link + `@orpc/react-query` utils, so components
  can do `const { data } = api.pages.list.useQuery({ tenantId })`. The
  actual `QueryClient` wiring lives in apps/web's providers tree
  (update_11).

### 6. `index.ts` — the package barrel

Re-exports `appRouter` (the composed object from `router-core.ts`, typed
so both client variants can infer from it), `Context`, `buildContext`,
and the six procedure factories. Nothing module-specific; modules merge
their own routers in at the `apps/web` level.

## Deps

Runtime:
- `@orpc/server` `^1.13`
- `@orpc/client` `^1.13`
- `@orpc/react-query` `^1.13`
- `@tanstack/react-query` `^5`
- `@modules-fm/db`, `@modules-fm/auth`, `@modules-fm/tenant`,
  `@modules-fm/env` (workspace)
- `zod` `^3.23`

Peer:
- `next@^15`, `react@^19`, `react-dom@^19`

Dev:
- `@modules-fm/typescript-config`, `@types/node`, `@types/react`,
  `next`, `typescript`.

## Verification plan

1. `pnpm install` at repo root — lockfile picks up the new package.
2. `pnpm --filter @modules-fm/orpc typecheck` — compiles cleanly.
3. `pnpm typecheck` at root (turbo) — 7/7 pass.
4. `pnpm build` at root — no regressions.
5. Open the draft PR against `main`; confirm CI goes green.

No runtime exercise yet — that comes with `apps/web` in update_11.

## Decisions to record (likely)

- Use `@orpc/server` fetch adapter over the Node adapter — the Next
  route handler runs on Web Fetch primitives.
- Routers defined as plain objects (not the `router(...)` helper) —
  simpler composition at the apps layer, matches what monorepo.md §
  illustrates.
- Stub procedures throw `ORPCError('NOT_IMPLEMENTED')` rather than
  returning fake data, so a caller can't accidentally ship with a
  wired-but-fake procedure.
- `publicTenantProcedure` resolves via `resolveTenant` (Node-runtime
  API) — procedures never run under Edge, so pulling the DB side in is
  fine. Middleware (apps/web) is the Edge boundary, and it uses
  `@modules-fm/tenant/host` only.

## Open questions / risks

- The exact shape of the oRPC React-Query helpers has been evolving
  across minor versions. If `@orpc/react-query` API is different from
  what's sketched above, the client variant gets adjusted without
  touching the router/procedure surface — those are the stable contract.
- No tests in this update; first real exercise happens when apps/web
  boots in update_11. If a procedure's Zod schema turns out to be
  wrong shape at call time, that's where it'll surface.

## State

in progress — plan written, implementation next.
