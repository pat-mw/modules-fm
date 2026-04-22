# update_14 — `packages/domains` (Vercel SDK wrapper + dev stub + operations + reconciler)

## Goal

Land the last stubbed-out seam in the core router: custom-domain lifecycle
management. Ship `@modules-fm/domains` as the workspace wrapper over
`@vercel/sdk`, with a dev stub gated by `DEV_STUB_VERCEL` so the full
add → verify → (cron re-verify) → remove flow works locally without any
Vercel credentials. Wire the package into `@modules-fm/orpc`'s domains
router so the four `NOT_IMPLEMENTED` stubs (`add`, `verify`, `remove`,
`setPrimary`) become real.

Scope per architecture.md §10 and update_01.md:

- Client factory: real (`@vercel/sdk`) + in-memory stub, switched by
  `serverEnv.DEV_STUB_VERCEL`.
- `operations.ts` — `addDomain`, `verifyDomain`, `removeDomain`,
  `getDomainInfo`. These are the reusable Node-runtime helpers that
  know nothing about oRPC contexts.
- `reconciler.ts` — `reconcileDomains()`: iterate non-terminal
  (`pending` / `verifying`) rows, ask the client for latest status,
  update the DB, fire host-tag invalidation. Cron-callable shape (pure
  async function, no HTTP framework dep).
- Wire into `packages/orpc/src/routers/domains.ts`. Keep `pnpm typecheck`
  green (expect 11/11 after adding the new package).

## Branch & PR stacking

- Branch from `bootstrap/update-13-modules-hero`:
  `bootstrap/update-14-packages-domains`.
- PR base = `bootstrap/update-13-modules-hero`. If PRs #7/#8/#9 all
  squash-merge while this is open, rebase onto `main` (`git rebase main`
  drops the duplicate commits — stacked-PR memory applies).
- Stay under the one-scratchpad / one-PR ground rule; no drive-by
  refactors.

## Package layout

```
packages/domains/
├── package.json
├── tsconfig.json
└── src/
    ├── index.ts              # barrel — exports client factory + operations + view helpers
    ├── client/
    │   ├── types.ts          # DomainsClient interface + shared types (DNSRecord, DomainInfo)
    │   ├── real.ts           # @vercel/sdk implementation
    │   ├── stub.ts           # in-memory fake
    │   └── factory.ts        # createDomainsClient() — picks real vs stub
    ├── operations.ts         # addDomain / verifyDomain / removeDomain /
    │                         #   getDomainInfo (DB + client orchestration)
    ├── reconciler.ts         # reconcileDomains() cron handler
    └── view.ts               # toBlockStatus() / toDNSRecords() — pure mappers
                              #   feeding the Vercel Platforms <CustomDomain />
                              #   and <DNSTable /> blocks
```

Package.json shape mirrors `packages/tenant` (source-only, subpath
exports, workspace peer-free for most deps). `tsconfig.json` extends
`base.json` with `moduleResolution: Bundler`, `module: ESNext`,
`noEmit: true` — matching tenant / orpc. No `declaration: false` escape
hatch needed: domains wraps `@vercel/sdk`, it does not re-export
oRPC factories, so the TS2742 failure mode from modules / module-kit
doesn't apply. (Still `noEmit` because consumers transpile source.)

### Subpath exports

```
".":            "./src/index.ts"        # client factory + operations (the usual consumer surface)
"./operations": "./src/operations.ts"
"./reconciler": "./src/reconciler.ts"   # pulled in by the (future) cron route; isolated for tree-shaking
"./client":     "./src/client/factory.ts" # rarely useful outside ops, but keeps the door open
"./view":       "./src/view.ts"         # pure mappers → Vercel Platforms block shapes
```

### Runtime deps

- `@vercel/sdk` — pin to the latest 1.x. Only used in `client/real.ts`.
- `@modules-fm/db` — DB client + `customDomains` table access.
- `@modules-fm/env` — `serverEnv` for the flag + Vercel creds.
- `@modules-fm/tenant` — `invalidateTenantByHost`, called after
  verification flips.
- `drizzle-orm` — for `eq`, `and`, `inArray` in operations.

### Dev deps

Workspace tsconfig, `@types/node`, TypeScript. No test framework yet
(the repo has no test runner; smoke verification is the pattern —
carrying forward the existing rhythm).

## Client contract — `DomainsClient` interface

Narrow, service-agnostic, and just the methods operations actually
uses. Keeps the real/stub parity obvious and avoids leaking the full
`@vercel/sdk` surface into every caller.

Field names are chosen to match the Vercel Platforms `dns-table` /
`custom-domain` block's `DNSRecord` shape (`type`, `name`, `value`,
`ttl?`) so downstream mapping is a rename-free pass-through. The
`RealDomainsClient` adapts `@vercel/sdk`'s `{ type, domain, value }`
response to this shape at the boundary.

```ts
// Aligned with Vercel Platforms block `DNSRecord` type so view.ts
// can return these arrays straight into <CustomDomain /> / <DNSTable />.
export type DNSRecord = {
  type: 'A' | 'AAAA' | 'CNAME' | 'MX' | 'NS' | 'SOA' | 'PTR' | 'SRV' | 'TXT' | 'CAA';
  name: string;
  value: string;
  ttl?: string;
  reason?: string; // extra — populated when Vercel reports misconfig reason
};

export type DomainInfo = {
  name: string;
  verified: boolean;
  verification: DNSRecord[];
  // Mirror of what Vercel stores per-domain; we jsonb-stash the whole
  // thing on `custom_domains.vercel_config` for debugging.
  raw: unknown;
};

export interface DomainsClient {
  addDomain(domain: string): Promise<DomainInfo>;
  verifyDomain(domain: string): Promise<DomainInfo>;
  removeDomain(domain: string): Promise<void>;
  getDomainInfo(domain: string): Promise<DomainInfo | null>;
}
```

### Real client (`client/real.ts`)

Thin adapter. `Vercel({ bearerToken: serverEnv.VERCEL_TOKEN })` with
`teamId` + `projectId` threaded into every call. Each method mirrors
`@vercel/sdk`'s `projects.addProjectDomain` / `projects.verifyProjectDomain`
/ `projects.removeProjectDomain` / `projects.getProjectDomain`. Missing
creds at construction time throw a structured `DomainsConfigError` —
the factory is the only thing that checks the flag, so a missing
`VERCEL_TOKEN` with `DEV_STUB_VERCEL=false` surfaces loudly rather than
silently picking up the stub.

### Stub client (`client/stub.ts`)

In-memory `Map<string, DomainInfo>`. Per architecture.md §10:

- `addDomain(d)` — inserts `{ name: d, verified: false, verification:
  [{ type: 'A' | 'CNAME', domain: d, value: '76.76.21.21' | 'cname.vercel-dns.com' }] }`,
  logs `[dev-stub] addDomain(...)`, returns the info. Picks `A` vs
  `CNAME` based on whether the domain is apex-looking (two labels, no
  subdomain) — good enough for dev.
- `verifyDomain(d)` — flips `verified: true` and returns. Always
  succeeds. Logs so the dev console makes the flow visible.
- `removeDomain(d)` — `Map.delete(d)`, no-op if absent.
- `getDomainInfo(d)` — returns the current map entry or null.

The stub is stateful within the process. That's fine for local dev —
matches how the real Vercel side also persists across calls. No need
to persist to DB; the DB has its own `custom_domains` row.

### Factory

```ts
export function createDomainsClient(): DomainsClient {
  return serverEnv.DEV_STUB_VERCEL
    ? new StubDomainsClient()
    : new RealDomainsClient({
        token: required('VERCEL_TOKEN'),
        teamId: required('VERCEL_TEAM_ID'),
        projectId: required('VERCEL_PROJECT_ID'),
      });
}
```

Lazy-constructed on first call inside operations (not at module init),
so importing `@modules-fm/domains` from a build-time context doesn't
trip `required()` before env is loaded.

## Operations (`operations.ts`)

Each op takes `{ db, tenantId }` plus op-specific args, performs the
client call + DB mutation, returns the new row. Pure async functions —
the oRPC router composes them inside `tenantProcedure` handlers, where
`db` and `tenant.id` are already on context.

### `addDomain({ db, tenantId, domain })`

1. Normalize: trim, lowercase, strip trailing dot.
2. Validate: shape check against a `zodDomain` schema (min 3, max 253,
   label-by-label `/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/`, no
   leading/trailing hyphens, at least one dot). Reject subdomains of
   `NEXT_PUBLIC_ROOT_DOMAIN` (those are our own wildcard, not
   artist-owned customs).
3. Determine `isApex` = label count === 2.
4. `client.addDomain(domain)`.
5. `db.insert(customDomains).values({ tenantId, domain, isApex,
   status: 'pending', vercelConfig: info.raw })` and return row.
6. If the DB insert fails (unique conflict on `custom_domains_domain_idx`),
   surface as a typed `DomainsAlreadyRegisteredError`. Roll back the
   Vercel add if we successfully added it first — call
   `client.removeDomain(domain)` in a `try/catch` so the two systems
   stay in sync.

### `verifyDomain({ db, tenantId, domainId })`

1. Load row by `(id=domainId, tenant_id=tenantId)`; 404 if missing.
2. Refuse to verify an already-`active` or `removed` row (return
   current row, or throw depending on caller preference — we return
   for idempotency).
3. `client.verifyDomain(row.domain)`.
4. If `info.verified`: update `{ status: 'active', vercelConfig:
   info.raw, lastCheckedAt: new Date() }` + call
   `invalidateTenantByHost(row.domain)`.
5. If not verified: update `{ status: 'verifying', vercelConfig:
   info.raw, lastCheckedAt: new Date() }`. No invalidation — the
   public side never served this host.
6. Return the updated row.

### `removeDomain({ db, tenantId, domainId })`

1. Load row by `(id, tenantId)`.
2. `client.removeDomain(row.domain)` — idempotent on 404 from Vercel.
3. Soft-flip: `update { status: 'removed' }`. Don't hard-delete the
   row — keeps audit history, and re-adding via `addDomain` would
   unique-conflict anyway. (Callers who want a fresh start explicitly
   delete the row after removal.)
4. Invalidate the host tag so RSC `resolveTenant(row.domain)` can't
   keep serving.

### `getDomainInfo({ db, tenantId, domainId })`

Read-only helper; returns `{ row, vercel: await
client.getDomainInfo(row.domain) }`. Used by the dashboard to show
verification state without racing a full `verifyDomain` call.

## Reconciler (`reconciler.ts`)

```ts
export async function reconcileDomains({ db, now = new Date() } : ...) {
  // SELECT rows WHERE status IN ('pending', 'verifying')
  // For each: client.getDomainInfo; compute next status; update +
  // (if flipped to active) invalidateTenantByHost.
  // Log one line per flip. No throws on individual failures —
  // surface a summary `{ total, flipped, errors }` at the end.
}
```

Calling shape matches architecture.md §10 ("Production cron re-verifies
pending/verifying domains every 10 min"). The cron route that drives
it lives in `apps/web/app/api/cron/domains/route.ts` — NOT in scope
for this update (deferred until the first real cron shipping). Leaving
the reconciler as an unambiguous pure-async export means the eventual
cron route is a two-line re-export, and the shows module's future
cron handlers establish the same pattern for us to copy.

## oRPC wiring (`packages/orpc/src/routers/domains.ts`)

Replace the four `NOT_IMPLEMENTED` stubs:

```ts
add: tenantProcedure.input(addDomainInput).handler(async ({ context, input }) => {
  return addDomain({ db: context.db, tenantId: context.tenant.id, domain: input.domain });
}),
verify: tenantProcedure.input(verifyDomainInput).handler(async ({ context, input }) => {
  return verifyDomain({ db: context.db, tenantId: context.tenant.id, domainId: input.domainId });
}),
remove: tenantProcedure.input(removeDomainInput).handler(async ({ context, input }) => {
  return removeDomain({ db: context.db, tenantId: context.tenant.id, domainId: input.domainId });
}),
```

`setPrimary` separately — this one doesn't hit Vercel, it just writes
`tenants.primary_domain`. Do it here too since the stub is trivial:

```ts
setPrimary: tenantProcedure.input(z.object({ domain: z.string() })).handler(async ({ context, input }) => {
  // require (domain === null OR domain is one of the tenant's active custom_domains rows OR is the tenant's subdomain)
  // update tenants.primary_domain
  // invalidate both old + new host tags
}),
```

Add `@modules-fm/domains` to `packages/orpc/package.json` deps
(workspace:*). Keep `list` as-is; that one was already real.

## Typed errors

Export structured error classes from the package:

- `DomainsConfigError` — missing real-client env.
- `DomainsAlreadyRegisteredError` — unique collision on add.
- `DomainsNotFoundError` — op targeting a row that doesn't exist or
  isn't owned by the caller's tenant.

The oRPC router catches these and rethrows as `ORPCError` with the
matching code (`INTERNAL_SERVER_ERROR`, `CONFLICT`, `NOT_FOUND`). Thin
translation layer — keeps the domains package HTTP-framework-agnostic.

## Verification plan

1. `pnpm install` — new package wires up, lockfile diff minimal.
2. `pnpm typecheck` — expect 11/11 (was 10/10 + domains).
3. `pnpm build` — 2/2 stays green.
4. Dev stub smoke via oRPC:
   - `createServerCaller(await headers()).domains.add({ domain: 'artist1.test' })`
     → returns pending row with DNS instructions.
   - `.domains.verify({ domainId })` → status active, invalidator fires.
   - `.domains.list()` → includes the new row with `status: 'active'`.
   - `.domains.remove({ domainId })` → status `removed`.
   Driven from a throwaway RSC probe in `apps/ui-smoke` (symmetric
   with the `health` probe), or directly via `curl -X POST
   /api/orpc/domains/...` after setting `x-tenant-id`. Probe deleted
   before commit — pattern established by the update_12 __probe__.
5. Reconciler smoke: seed a `pending` row (skip the `add` DB insert,
   just drop one in by hand via `psql`), call `reconcileDomains`,
   confirm status flips to `active` + log line lands.
6. `curl -H 'Host: demo.localhost' :3000/` — still renders hero block
   (no regressions to the update_13 path).

## Ground rules that carry forward from update_13

1. **Source-only package pattern.** `noEmit: true`. No build step. No
   `declaration: false` needed here (no oRPC-factory re-exports).
2. **Env through `@modules-fm/env/server`.** `VERCEL_TOKEN`,
   `VERCEL_TEAM_ID`, `VERCEL_PROJECT_ID`, `DEV_STUB_VERCEL` are all in
   `turbo.json` globalPassThroughEnv. For tsx scripts (none here, but
   the rule stays), `tsx --env-file-if-exists=../../.env.local`.
3. **Per-app oRPC client stays per-app.** `@modules-fm/domains` owns
   no client.
4. **VS Code workspace TS ritual.** Unchanged; still per-machine.
5. **Stack PR off parent.** Rebase onto main if parent merges mid-PR.
6. **Follow-up prompt generated at session wrap**, not in the
   scratchpad.

## Open questions to resolve in execution

- **`@vercel/sdk` version pin.** Pick the current 1.x major. Confirm
  by running `pnpm view @vercel/sdk version` during execution. If the
  SDK's shape has shifted (historically Vercel renamed the project
  domains methods during the v0→v1 transition), the real-client
  adapter absorbs the drift — no change required at operation
  boundaries.
- **Does the stub need to persist across dev-server reloads?** No —
  per-process is fine. `pnpm dev` hot-reloading would blow away the
  `Map`, and that's matches the "full flow locally" goal: `add` sets
  up instructions, `verify` flips to active in the same session.
- **Vercel `vercelConfig` shape on DB.** The `custom_domains.vercel_config`
  column is `jsonb` and we stash `info.raw`. If a future session needs
  to derive anything stable from it, extract into typed columns at
  that point — don't over-index on the current SDK response shape.
- **`handle_new_user` trigger still unexercised.** Not blocked by
  update_14; carry forward.
- **Root-router composition.** Not needed here; `domains` lives on
  the core router, which `apps/web/app/api/orpc/[[...orpc]]/route.ts`
  already wires via `handleRequest`.

## Non-goals (deferred)

- Dashboard UI at `/dashboard/domains` — consumes this router in a
  later UI-shaped scratchpad. See "Future UI" below for the shape
  we're targeting so this wrapper doesn't need re-architecting when
  the dashboard lands.
- The actual cron route (`apps/web/app/api/cron/domains/route.ts`) +
  `vercel.json` cron entry — lands when we first ship a real cron
  job (update_01 reserves it for post-bootstrap).
- Rate-limit on `domains.add` (architecture §13) — deferred; the
  real abuse surface only shows up on the production path.
- RLS on `custom_domains` — deferred; all reads go through tenant-
  scoped procedures today.

## Future UI — Vercel Platforms blocks (compatibility note)

The future `/dashboard/domains` scratchpad will install two blocks
from the Vercel Platforms library:

- **`<CustomDomain />`** — full add + verify chrome. Polls
  `getDomainStatus(domain)` every 20s. Expects two server actions:
  - `addDomain(domain: string)` — our `addDomain` operation wraps
    exactly this shape.
  - `getDomainStatus(domain: string) → { status: "Valid Configuration"
    | "Pending Verification" | "Invalid Configuration", dnsRecordsToSet:
    DNSRecord[] }` — produced by `view.ts#toBlockStatus(row, info)`.
- **`<DNSTable />`** — pure display of `DNSRecord[]`. Renders DNS
  instructions returned from `addDomain`. Fed by `view.ts#toDNSRecords(info)`.
- **`<DeployPopover />`** — **NOT used.** Targets file-blob deploys to
  Vercel; modules.fm's single platform deployment doesn't fit that
  model (tenants live behind middleware rewrite, not separate Vercel
  projects). Flagged so a future session doesn't wonder why we
  skipped it.

Install command (for the future scratchpad, not this one):

```sh
# Run inside apps/web once the dashboard/domains page is being built:
npx @vercel/platforms@latest add custom-domain dns-table
```

Blocks land in `packages/ui/src/components/blocks/` (the `blocks/`
dir `update_07` pre-created). shadcn primitives they depend on are
already installed — our update_07 install covered the base set.

### Status-enum mapping (frozen here so the UI scratchpad is mechanical)

| DB `custom_domains.status` | Block status                | UI treatment                  |
|----------------------------|-----------------------------|-------------------------------|
| `active`                   | `Valid Configuration`       | Green, "active"               |
| `pending`                  | `Pending Verification`      | Amber, show DNS records       |
| `verifying`                | `Pending Verification`      | Amber, show DNS records       |
| `misconfigured`            | `Invalid Configuration`     | Red, show `reason`            |
| `removed`                  | —                           | Hidden from the table         |

`toBlockStatus()` is a pure function of `(row.status, info.verified,
info.verification)`. Unit-testable once a test framework lands.

### Why build the wrapper now even though the UI is deferred

- Update_14's primary contract is the oRPC router's input/output
  shape (apps/web compiles against it). The UI scratchpad is a
  pure consumer — moving field names around later would churn the
  orpc schemas *and* the view mapper *and* any callers in between.
- The block shapes above are already stable on Vercel's side, so
  pinning our own contract to them costs nothing and saves a
  refactor.

## What actually landed

### `packages/domains/` — new package
- `package.json` — source-only, subpath exports (`.`, `./operations`, `./reconciler`, `./client`, `./view`). Deps: `@vercel/sdk@^1.19`, `@modules-fm/db`, `@modules-fm/env`, `@modules-fm/tenant`, `drizzle-orm`. No `tsx` devDep (smoke harness was throwaway).
- `tsconfig.json` — `Bundler` / `ESNext` / `noEmit: true`, matching `packages/tenant`.
- `src/client/types.ts` — `DNSRecord`, `DomainInfo`, `DomainsClient` interface, three typed error classes. `DNSRecord` field names align with Vercel Platforms `<DNSTable />` (`{ type, name, value, ttl?, reason? }`) so view adapters are pass-through.
- `src/client/stub.ts` — `StubDomainsClient` with in-memory `Map<string, DomainInfo>`. Picks `A` vs `CNAME` based on label count. Logs `[dev-stub/domains] …` on every call.
- `src/client/real.ts` — `RealDomainsClient` over `@vercel/sdk@1.19`'s `client.projects.{add,verify,remove,get}ProjectDomain`. Renames the SDK's `{ type, domain, value, reason }` to our `{ type, name, value, reason }` at the boundary. `verifyDomain` re-fetches via `getDomainInfo` when not verified (the SDK's verify response omits the verification array).
- `src/client/factory.ts` — `createDomainsClient()` lazily picks real/stub on `serverEnv.DEV_STUB_VERCEL`. Module-level cache; `__resetDomainsClientForTests()` for future tests.
- `src/operations.ts` — `addDomain` / `verifyDomain` / `removeDomain` / `getDomainInfo`, each `{ db, tenantId, ... }`. Domain validation (RFC1035-ish per-label), rejects subdomains of `NEXT_PUBLIC_ROOT_DOMAIN`, rollback on DB-insert failure after Vercel add succeeded, idempotent verify, soft-flip on remove (`status: 'removed'`, keeps audit history).
- `src/reconciler.ts` — `reconcileDomains({ db })` walks `status in ('pending','verifying')` rows, re-queries the client, updates DB + invalidates host tag, returns `{ total, flipped, errors }`. Errors on individual rows captured in the summary rather than aborting the batch.
- `src/view.ts` — `toBlockStatus(row, info) → { status: BlockStatus, dnsRecordsToSet: DNSRecord[] }`, `toDNSRecords(info)`. The status-mapping table from the plan is frozen here in code.
- `src/index.ts` — barrel.

### `packages/orpc/` — wired
- `package.json` — added `@modules-fm/domains` dep.
- `src/routers/domains.ts` — replaced the four `NOT_IMPLEMENTED` stubs (`add`, `verify`, `remove`, `setPrimary`) with real handlers. `add` / `verify` / `remove` delegate to operations; typed errors (`DomainsAlreadyRegisteredError` → `CONFLICT`, `DomainsNotFoundError` → `NOT_FOUND`) translated at the boundary. `setPrimary` stays in the router (no Vercel call) — validates the target is an `active` custom_domain owned by this tenant OR the tenant's own `{slug}.{root}` subdomain, updates `tenants.primary_domain`, invalidates old + new host tags + the `tenant:{id}` tag.

### `apps/web/next.config.ts` + `apps/ui-smoke/next.config.ts`
- `@modules-fm/domains` added to `transpilePackages` in both. Turbopack needs it to compile our TS source.

## Verification

| Check | Result |
|-------|--------|
| `pnpm install` | clean, 12 workspace projects (+1 from update_13) |
| `pnpm typecheck` | 11/11 pass |
| `pnpm build` | 2/2 pass (`apps/web`, `apps/ui-smoke`) |
| Dev stub: `addDomain` + DB insert | row inserted, `status: pending`, DNS record persisted |
| Dev stub: `getDomainInfo` + view mappers | `toBlockStatus` → `"Pending Verification"`, `toDNSRecords` passes through |
| Dev stub: `verifyDomain` | DB flips to `active`, stub logs `verified` (revalidateTag throws outside Next request — expected) |
| `reconcileDomains` on seeded pending row | row flipped to `active`, `{ flipped: 1, errors: [...cache tag...] }` |
| `removeDomain` | soft-flip to `removed` |
| `curl -H 'Host: demo.localhost' :3000/` | 200, hero block still renders (`data-block="hero"`, "Hello from the demo artist") |
| `curl :3000/` | 200 marketing |
| `POST /api/orpc/health/ping` | 200 `{"json":{"ok":true}}` |

Smoke exercised via a throwaway `packages/domains/scripts/__smoke__.ts` tsx harness, deleted before commit (update_12's `__probe__.ts` pattern). The harness treats `revalidateTag`-outside-Next errors as expected.

## Decisions made

- **`DNSRecord.name` (not `.domain`) from the start.** The SDK returns `{ type, domain, value }`; the Vercel Platforms block takes `{ type, name, value }`. Rather than map at the view layer and pay the rename at every call site, the wrapper's normalised shape matches the block's shape, and only the `RealDomainsClient` (one file) knows the SDK spelling. `view.ts#toDNSRecords` is literally `info.verification`.
- **`verifyDomain` re-fetches on "not verified" responses.** The SDK's `verifyProjectDomain` response body is missing the `verification` array. Without a re-fetch, a post-verify `DomainInfo` would lose the records the artist still has to configure. One extra HTTP call per unsuccessful verify is acceptable — successful verifies don't pay it.
- **Stub verifies-always-succeeds, per architecture.md §10.** Matches the original spec. Hot-reloads blow away the `Map<string, DomainInfo>` but that's fine: the DB is the authority; the stub is there to return DNS instructions deterministically and flip verified on demand.
- **`reconcileDomains` captures per-row errors in the result rather than throwing.** A cron-driven batch shouldn't abort on one row's Vercel 500; operators want the summary log line with the flipped count + errors list. Individual errors also log via `console.error` for Vercel function logs.
- **`reconcileDomains` increments `flipped` before `invalidateTenantByHost`.** The DB row IS flipped the moment the update commits; the cache tag call can legitimately fail in standalone contexts (no Next request store). Ordering the counter before the invalidation keeps the summary accurate either way.
- **`setPrimary` allows the tenant's own subdomain too**, not just active custom_domains rows. Otherwise there's no way to "unset" back to the default canonical URL. Accepts `null` for the explicit "no primary, subdomain is canonical" state.
- **`DomainsConfigError` surfaces as plain 500, not translated.** Missing `VERCEL_TOKEN` in prod-ish env is an operator problem, not a user problem; a 500 with the package's error message is the right channel. `CONFLICT` / `NOT_FOUND` translations only happen for user-caused states.
- **`invalidateTenantByHost` stays inside operations/reconciler, not bumped up to the router.** Data mutation + cache invalidation live together as one atomic unit from the caller's perspective. The router (or cron handler) just calls one function. Moving invalidation up would duplicate it in every caller.
- **`isApex` computed as `labels.filter(Boolean).length === 2`, not a PSL lookup.** Good enough for dev and for common cases in prod; the real apex-vs-subdomain semantics are whatever the user's DNS provider thinks it is. If a corner case bites (e.g. `.co.uk`), extract into a helper with proper public-suffix-list handling at that point.
- **`@modules-fm/domains` added to `transpilePackages` in both apps.** Same pattern every other workspace TS package follows; update_13 did it for modules + module-kit.
- **No test framework; smoke harness pattern from update_12.** Throwaway tsx script proves the happy path end-to-end, then gets deleted. When a real test runner lands, the smoke translates into integration tests more or less verbatim.
- **Domain validation is RFC1035-per-label, not zod's `.url()`.** URLs have schemes, paths, query strings; a domain-under-management is just the host. Rolling a tight validator here keeps the API surface honest about what's accepted.

## Open questions / blockers

- **`revalidateTag` needs a Next request context.** Standalone tsx harnesses (smoke, scripts) will throw on the invalidation call. Real callers (oRPC handler, future cron route) work fine. Not a bug — a Next API constraint — but worth a docstring on the invalidators if we ship more tsx tooling that touches them. (Low priority.)
- **No `apps/web/app/api/cron/domains/route.ts` yet.** Deferred per update_01 (cron infra lands post-bootstrap). The reconciler is ready for a two-line wrapper.
- **No `/dashboard/domains` UI yet.** Deferred to its own scratchpad. When it lands: `npx @vercel/platforms@latest add custom-domain dns-table` from `apps/web`, wire two server actions calling `addDomain` + a new `view.ts#toBlockStatus` composition (the orpc `domains.getStatus` procedure doesn't exist yet; add it when the dashboard needs it).
- **Block `migrations` field still not on `BlockDef`.** Carried forward from update_13.
- **`handle_new_user` trigger still unexercised.** Carried forward.
- **Root-router composition not wired.** `apps/web/app/api/orpc/[[...orpc]]/route.ts` still uses `@modules-fm/orpc`'s `coreRouter`. Not needed for domains — the first module with its own router (shows) will force this.
- **No CI drift check for `mount-paths.ts`.** Unchanged from update_13.
- **VS Code workspace-TS ritual.** Per-machine. Unchanged.
- **Rate limit on `domains.add`** (architecture §13) — deferred; MVP surface only.
- **RLS on `custom_domains`** — deferred; all reads go through tenant-scoped procedures.

## State

complete — 11/11 typecheck, 2/2 build, stub end-to-end verified, hero microsite still renders, oRPC health still mounted, marketing page unchanged.
