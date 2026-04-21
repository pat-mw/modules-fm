# update_09 — `packages/tenant` (host parsing + tenant resolver + invalidation)

## Goal

The two sides of "which tenant am I serving?":

1. An **edge-safe** `parseHost` at the entry point (middleware) that
   normalises every host shape (bare, `www`, tenant-subdomain, localhost,
   Vercel preview, custom domain) to one of two canonical cases — `root`
   or `{ kind: 'tenant', host }` — with zero DB, zero Node APIs.
2. A **Node-runtime** `resolveTenant(host)` that takes the canonical host
   and reads the DB (via `@modules-fm/db/queries`), wrapped in
   `unstable_cache` for per-host memoisation and tag-based invalidation.

Dual subpath exports keep these apart so middleware never pulls Drizzle.

## What changed

- `packages/tenant/package.json` — subpath exports `.`, `./host`,
  `./reserved`, `./invalidate`. Runtime deps: `@modules-fm/db`,
  `@modules-fm/env` (workspace). Peer dep: `next@^15`. Dev deps: workspace
  tsconfig, `next`, `@types/node`, TypeScript.
- `packages/tenant/tsconfig.json` — extends `base.json`, overrides to
  `Bundler` resolution + `ESNext` module (so `next/cache` resolves
  through Next's bundler-style conditional exports — `NodeNext` trips on
  the absence of an explicit `./cache` entry in Next's `package.json`).
- `packages/tenant/src/reserved.ts` — `RESERVED_SUBDOMAINS`
  `ReadonlySet<string>` with the 16-entry blocklist from architecture §3,
  the `SLUG_REGEX` (2–32 chars, lowercase alphanumeric + internal
  hyphens), and an `isValidTenantSlug(slug)` helper used at write time.
- `packages/tenant/src/host.ts` — `parseHost(hostname, rootDomain)`.
  Edge-safe: only imports from `./reserved` (plain constants/regex).
  Handles: bare root, `www.root`, root-subdomain, `.localhost`, bare
  `localhost`, `*.vercel.app` previews (strips `---<branch>` suffix),
  custom domains (pass-through). Reserved or malformed labels fall
  through to `{ kind: 'root' }` rather than erroring — upstream already
  enforces slug validity at signup, so a rogue host doesn't need to
  crash the request.
- `packages/tenant/src/resolve.ts` — `resolveTenant(host)` returns
  `ResolvedTenant | null`. Per-call `unstable_cache` wrapping (Next's
  `tags` option is static, so per-host tags require per-call keyParts +
  tags arrays). Tagged `host:<host>`, `revalidate: 300`. Calls
  `loadTenantContextByHost(host, clientEnv.NEXT_PUBLIC_ROOT_DOMAIN)` —
  the DB side was already written in update_06.
- `packages/tenant/src/invalidate.ts` — `invalidateTenantByHost(host)`
  and `invalidateTenantById(id)`. Thin wrappers over `revalidateTag`
  with documented trigger conditions.
- `packages/tenant/src/index.ts` — Node-runtime barrel. Exports
  `resolveTenant`, the invalidators, and re-exports from `./reserved`
  and `./host` for convenience (so callers on the Node side don't need
  two imports for the common case).
- Ad-hoc test under `/tmp/test-parse-host.ts` (not committed) — ran 15
  host shapes through `parseHost` via `pnpm dlx tsx`, all pass: bare
  root, www root, reserved subdomain → root; valid slug on modules.fm /
  localhost / vercel.app → canonical tenant host; custom domain →
  pass-through; uppercase normalised to lowercase; too-short /
  leading-hyphen / trailing-hyphen → root.

## Verification results

| Check | Result |
|-------|--------|
| `pnpm install` at root | clean, 10 workspace projects |
| `pnpm --filter @modules-fm/tenant typecheck` | pass |
| `pnpm typecheck` (turbo) | 6/6 pass |
| `pnpm build` | pass (ui-smoke cached) |
| `parseHost` ad-hoc tests (15 cases) | 15/15 pass |

## Decisions made

- **Two subpath entries for the same package, not two packages.** The
  architecture spec calls for an edge-safe module (`/host`) and a
  Node-only module (root). Kept as one package with dual subpaths
  because there's real shared code (`RESERVED_SUBDOMAINS`, `SLUG_REGEX`)
  and nothing in `host.ts` pulls in a Node or DB dep. Publishing two
  packages would force duplication or a third "shared-constants"
  package. Edge safety is enforced by what `/host.ts` imports, not by
  package boundaries.
- **`parseHost` takes `rootDomain` as a parameter**, not via
  `@modules-fm/env/client`. Keeps the function pure (easier to test),
  avoids a circular dep risk between tenant and env, and lets the
  middleware pass `process.env.NEXT_PUBLIC_ROOT_DOMAIN!` directly
  without going through the validator (middleware doesn't need full
  env validation — a single string).
- **Reserved/malformed sub → `{ kind: 'root' }`, not an error.** Spec
  says reserved labels map to root. The more interesting question was
  what to do with *invalid* shapes (uppercase, leading hyphen, too
  short). Two options: error, or fall through to root. Fall-through is
  safer: the middleware only ever has to handle two kinds, and a
  malformed host just sees the marketing page instead of crashing. If
  we later want hard errors, we can add a strict mode.
- **`resolveTenant` per-call `unstable_cache` wrapping.** Next's
  `tags` option on `unstable_cache` takes a static `string[]`, not a
  function of the cached fn's args (the spec snippet in
  `docs/architecture.md` §8 showed a function form — that was
  aspirational, not the current API). Per-call wrapping is the
  documented pattern for per-key tags. Added inline comment to that
  effect. Tag used: `host:<host>` only (see next bullet).
- **No `tenant:<id>` tag on `resolveTenant`.** Tempting, but the tenant
  id isn't known until *after* the DB lookup, and re-wrapping a
  second time to attach it creates a cache-busting bug (id-keyed
  entry wouldn't get invalidated when the host-keyed entry is). The
  architecture's "two tags" direction is for tenant **page rendering**
  (where the id is known upstream) — page/route RSCs downstream
  should tag their own `unstable_cache` entries with both
  `host:<host>` and `tenant:<id>`. Documented in resolve.ts and
  invalidate.ts.
- **Module resolution bumped to `Bundler` / `ESNext`.** The base
  tsconfig uses `NodeNext`, which strictly follows Node's ESM
  resolution rules and chokes on `import { unstable_cache } from
  'next/cache'` because `next`'s `package.json` exports don't include
  a NodeNext-friendly `./cache` entry. `Bundler` resolution matches
  how Next/Webpack actually loads the module. Same pattern the db and
  ui packages already use for their own reasons.
- **`@types/node` explicit in tenant's devDependencies.** Without it,
  typechecking tenant follows the import path through
  `@modules-fm/env/client` (source TS) and fails on `process` typing
  — pnpm's strict hoisting means env's own @types/node isn't in
  tenant's resolution tree. Minor duplication in devDeps is cheaper
  than teaching TypeScript to see sibling package devDeps.

## Open questions / blockers

- **`revalidate: 300`.** Spec-derived. Likely fine for MVP; when we
  have real traffic and real write frequency, this is the first knob
  to tune. If a domain gets verified and the old cache entry is
  serving stale `null`, the invalidator call from
  `orpc.domains.verify` is the authoritative bust — the TTL is just
  the safety net.
- **Cache tag collision with future "platform-wide" invalidations.**
  If we ever need `revalidateTag('tenant:all')`-style blast-radius
  invalidation, we'll need to emit a shared tag. Not needed yet.
- **No unit tests committed.** The ad-hoc `tsx` script covered
  `parseHost` well enough for now. Once a test framework lands at
  the repo level (vitest is the obvious pick), move these in as a
  real suite. Not blocking.

## State

complete — 6/6 typecheck + build pass, parseHost behaves correctly
across all 15 host shapes in the architecture table.

## For the next session

`packages/tenant` gives you two entry points:

```ts
// In Edge middleware (apps/web/middleware.ts):
import { parseHost } from '@modules-fm/tenant/host';

// In Node RSCs, route handlers, oRPC procedures:
import {
  resolveTenant,
  invalidateTenantByHost,
  invalidateTenantById,
  RESERVED_SUBDOMAINS,
  isValidTenantSlug,
} from '@modules-fm/tenant';
```

Never mix them — importing the root entry into middleware pulls
Drizzle into the Edge bundle and breaks deploy.

Next in the bootstrap plan: update_10 — `packages/orpc`. Context
builder, the full procedure ladder (`publicProcedure`,
`authedProcedure`, `tenantProcedure`, `platformAdminProcedure`,
`moduleProcedure(slug)`, `publicTenantProcedure`), and the core
routers (auth, tenants, members, pages, pageBlocks, tenantModules,
domains, assets, admin). `publicTenantProcedure` will be the first
real consumer of `resolveTenant` — so if there's a bug in the
resolver, it'll surface there.
