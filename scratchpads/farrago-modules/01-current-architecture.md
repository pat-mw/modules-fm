# 01 — Current Architecture: how modules.fm works today

> The foundation the three Farrago modules build on. This is the most citation-dense
> doc in the set — every claim below is verified against the modules.fm codebase
> (source of truth) with `file:line`, and against the canonical MDX under
> `apps/docs/content/docs/` with `doc#section`. Where docs and code disagree, **code wins**
> and the drift is flagged inline.
>
> Siblings: [[00-overview]] · [[02-events-module]] · [[03-ticketing-module]] ·
> [[04-memberships-module]] · [[05-platform-upgrades]] · [[06-roadmap-risks]] ·
> [[07-open-questions]]

## Recommendation (read first)

modules.fm is **a near-perfect substrate for Farrago's "now" goals and a tractable one for
the "near future" goals — provided we treat it as a substrate and not a target to edit.**
The platform already gives us, for free and per-tenant: code-generated routes, a two-tier
read pattern (operator + anonymous-visitor), private signed-URL storage, host-resolved
tenant isolation, custom domains, and a generic dashboard mount. The `shows` module
(soon `events`) plus the `stream` module together demonstrate **every structural pattern**
ticketing needs — private buckets, tokenised anonymous access, two-tier oRPC, data-heavy
managers. Farrago can become a tenant on `events.farrago.club` with **zero platform code
changes** today.

The catch is equally clear and is the whole reason [[05-platform-upgrades]] exists:
**commerce and end-user identity are genuinely greenfield.** There is no payments package,
no email package, no webhook/cron route consumer, no anonymous-write procedure tier, no
inter-module dependency mechanism, and — the biggest gap — **no end-user/member identity at
all**. Understand the foundation in this doc; then [[05-platform-upgrades]] owns closing
those gaps, [[02-events-module]]/[[03-ticketing-module]]/[[04-memberships-module]] own the
module designs, and [[06-roadmap-risks]] sequences it.

---

## 1. The module abstraction

A module is a **self-contained feature pack declared entirely inside
`packages/modules/src/<slug>/`** and registered in code via `defineModule(...)`. It has a
two-part authored contract:

- A static **`Manifest`** (`packages/module-kit/src/types.ts:144-160`): `slug`, `version`,
  `name`, `category` (required), optional `description`/`iconUrl`, and a required
  `capabilities` object — authored as `... as const satisfies Manifest` so literal types
  propagate (`shows/manifest.ts:67`).
- A runtime **`ModuleExport`** (`packages/module-kit/src/types.ts:195-213`), the default
  export of `index.ts`: `manifest`, `blocks` (required map), optional `orpcRouter` (typed
  `unknown` — see below), optional `settingsSchema` (Zod), optional
  `dashboard: { Manager?, Settings? }`.

`defineModule`/`defineBlock` (`packages/module-kit/src/define.ts:34-49`) are pure runtime
identity functions that exist only to pin types for inference.

### `capabilities` — the authoritative discriminator

The `ModuleCapabilities` type lives on the DB side as the type of the `modules.capabilities`
JSONB column (`packages/db/src/schema/core.ts:85-126`) and is re-exported through
`@modules-fm/module-kit` so the column and every manifest share one shape
(`module-kit/src/types.ts:36-40`). It declares:

- `blocks?: string[]` — block slugs the module ships (must match `ModuleExport.blocks` keys).
- `routes?: { mountPath, layouts?, pages?, topLevelPages? }`
  (`core.ts:63-83` for the layout/page sub-shapes):
  - `mountPath` — URL prefix on every tenant host (e.g. `/shows`). A module with only
    `mountPath` and no `pages` reserves the prefix without generating shims.
  - `pages[]` / `layouts[]` — each references a **named export** from the module's
    `routes/index.ts` barrel (`routes/client.ts` for error boundaries).
  - `topLevelPages[]` — pages mounted at the **tenant root** (outside `(modules)/`), e.g.
    stream's `/share/<id>`. The leading segment is auto-reserved; two modules claiming the
    same segment is a sync-time error (`module-routes-codegen.ts:171-177`).
- `server?: { orpc?, webhooks?, cron? }`:
  - `orpc?: boolean` — declares the module ships an oRPC router (wired separately, §3).
  - `webhooks?: string[]` — **DECLARED BUT UNWIRED**: it only feeds a dashboard badge
    (`capability-badges.tsx:13-19`); nothing materialises a route handler. → [[05-platform-upgrades]].
  - `cron?: { slug, schedule }[]` — feeds `vercel.json` codegen **only**
    (`vercel-json-codegen.ts:33-41`); the consuming `/api/cron/[jobSlug]/route.ts` **does
    not exist**. → [[05-platform-upgrades]].
- `schema?: { prefix }` — naming convention only (e.g. `m_shows_`); codegen does nothing
  with it (real table registration is via `schemas.ts`, §6).
- `settings?: boolean` — flags per-tenant settings.

> **Drift:** `architecture.mdx:558-568` types `routes` as just `{ mountPath }` — stale;
> the real type adds `layouts/pages/topLevelPages`. `architecture.mdx:396-400` and
> `tenant-routing.mdx` document `/api/modules/.../webhooks/[hookSlug]/route.ts` and
> `/api/cron/[jobSlug]/route.ts` as existing files — **neither exists**; `apps/web/app/api`
> holds only `orpc/[[...orpc]]` and `debug-trace`.

### `BlockDef` — the page-builder unit

`BlockDef<TConfig>` (`packages/module-kit/src/types.ts:98-132`): `slug`, `name`,
`schema` (Zod, **must be SYMMETRIC** — no `.default()`/`.optional()`, validated at write-time
AND render-time; defaults live on `default`, not the schema —
`shows/blocks/upcoming-shows/schema.ts:1-16`), `default`, `Render` (server component,
receives `{ config, tenant, data? }`), `Editor` (client, controlled `{ config, onChange }`),
optional `useData?` (client hook for live builder preview). There is **no** server-loader
field on `BlockDef`; server loaders are registered separately in
`packages/modules/src/server-loaders.ts` (`SERVER_BLOCK_LOADERS`) to keep DB imports off the
client path. Block-config migrations live in `module-kit/src/versioning.ts`.

### The seven-part module shape (anatomy)

```
packages/modules/src/<slug>/
├── manifest.ts          (1) Manifest: slug/version/name/category + capabilities
├── index.ts             (2) defineModule({ manifest, blocks, settingsSchema?, dashboard? })
│                            — does NOT export orpcRouter (would drag server code
│                              into client bundles — shows/index.ts:25-46)
├── blocks/<block>/       (3) BlockDef per block: schema (symmetric Zod), default,
│   ├── schema.ts             Render (server), Editor (client), useData? (client)
│   ├── Render.tsx
│   ├── Editor.tsx
│   └── useData.ts
├── routes/              (4) named exports → page.tsx/layout.tsx codegen targets
│   ├── index.ts             (server barrel)
│   └── client.ts            (client barrel, for error boundaries)
├── server/             (5) two-tier reads + writes
│   ├── queries.ts           direct Drizzle in unstable_cache (SSR/loaders)
│   └── orpc.ts              moduleProcedure CRUD + public.* sub-router
├── schema.ts           (6) pgTable defs: m_<slug>_* + tenant_id cascade
├── settings.ts         (7) Zod settingsSchema (→ JSON-Schema snapshot at sync)
└── dashboard/              Manager.tsx + Settings.tsx (mounted generically)
```

**No inter-module dependency field exists anywhere** in `Manifest`, `ModuleCapabilities`, or
`ModuleExport` (grep for `depends|requires|dependsOn|needs|prerequisite` returns zero hits in
type code). This is a hard blocker for ticketing→events and membership→ticketing+events; the
fix (a new `dependsOn?` field + sync-time validation + enable-time enforcement) is owned by
[[05-platform-upgrades]].

---

## 2. Registry + codegen + the EXACT apps/web boundary

### Registration: the hand-authored edits (all inside `packages/modules`)

Adding a module is a tiny, fixed set of edits, **none in `apps/web`**:

| Edit | File | Lines added | When |
| --- | --- | --- | --- |
| Register module | `packages/modules/src/registry.ts:29-34` | 1 (keyed import) | always |
| Wire oRPC router | `packages/modules/src/routers.ts:18-24` | 1 (import + key) | if `server.orpc` |
| Register tables | `packages/modules/src/schemas.ts:19-24` | N (one per `pgTable`) | if it has tables |
| Subpath exports | `packages/modules/package.json:13-24` | per-subpath entries | if it ships routes/client |

`MODULE_REGISTRY` (`registry.ts:29-34`) is the single source of truth keyed by slug
(`satisfies Record<string, ModuleExport>`); today it holds `shows`, `stream`, `hero`, `links`.
Router wiring is kept **explicit, not registry-walked** because `ModuleExport.orpcRouter` is
typed `unknown` (to dodge oRPC's deeply-generic types), so named imports in `routers.ts`
preserve full procedure-level types into `RouterClient<AppRouter>` (`routers.ts:6-12`).
`schemas.ts` is a strict barrel: **every export must be a `pgTable`** (drizzle-kit walks it).

### What codegen turns manifests into

`pnpm modules:codegen` (`scripts/codegen.ts:31-51`) runs three **pure, DB-free** builders;
`pnpm modules:sync` (`scripts/sync.ts:149-174`) runs the same three **plus** DB migrations and
the catalog upsert (after `db:migrate`, per `turbo.json:59-62`):

1. **`packages/modules/src/mount-paths.ts`** (`mount-paths-codegen.ts:32-71`) — collects every
   `routes.mountPath` + the leading segment of every `topLevelPages[].pattern`, dedupes +
   sorts → `RESERVED_MOUNT_PATHS`. Today: `["/music","/share","/shows"]`
   (`src/mount-paths.ts:20-24`).
2. **`apps/web/vercel.json`** (`vercel-json-codegen.ts:33-54`) — flatMaps every
   `server.cron[]` into `{ path: '/api/cron/<slug>.<cronSlug>', schedule }`. Empty today.
3. **Route-shim tree** under `apps/web/app/s/[host]/(modules)/<mountPath>/` (+ top-level pages
   under `[host]/<segment>/`) (`module-routes-codegen.ts:103-276`). Per module with `pages`:
   - a module-root `layout.tsx` carrying the tenant guard (§4),
   - one `page.tsx` per page as a thin
     `export { Page as default } from '@modules-fm/modules/<slug>/routes'`,
   - nested layout re-exports, optional `loading.tsx`/`error.tsx` (`error.tsx` forced
     `'use client'` re-exporting from `<slug>/routes/client`),
   - `topLevelPages` materialised outside `(modules)/` with an inlined per-page guard.

`sync.ts` additionally upserts one `modules` catalog row per registry entry with
`capabilities` JSONB + `blockSchemas` (Zod→JSON-Schema) + `settingsSchema` snapshot
(`sync.ts:96-147`).

### The EXACT apps/web boundary

```
apps/web/app/
├── (platform)/                    ← HAND-AUTHORED (don't touch)
│   ├── dashboard/                    shell, nav, theme, settings
│   │   └── (shell)/modules/[moduleSlug]/page.tsx   ← GENERIC mount: getModule(slug)
│   │                                                  renders dashboard.Manager/Settings
│   └── admin/, (auth)/
├── s/[host]/                      ← HAND-AUTHORED PERIMETER
│   ├── layout.tsx                   tenant theme + (deliberately) NO AuthProvider
│   ├── not-found.tsx, [[...slug]]/  catch-all page renderer
│   ├── (modules)/                 ← 100% CODEGEN-OWNED, GITIGNORED
│   │   ├── .gitignore               (*  except .gitignore + README.md)
│   │   └── <mountPath>/...           layout/page/loading/error shims
│   └── <topLevelSegment>/         ← CODEGEN-OWNED (e.g. share/[shareId])
├── api/
│   ├── orpc/[[...orpc]]/route.ts   ← HAND-AUTHORED, the ONLY oRPC mount
│   └── debug-trace/                  dev only
├── middleware.ts                  ← HAND-AUTHORED (don't touch)
└── vercel.json                    ← CODEGEN-OWNED
```

**Safety mechanism (why "don't touch apps/web" is real):** every generated file begins with
`GENERATED_HEADER` = `// AUTO-GENERATED by @modules-fm/modules sync — do not edit.`
(`module-routes-codegen.ts:36-37`). On orphan cleanup, codegen **refuses to delete** any file
under `(modules)/` whose first line isn't that header — it throws, telling you to migrate the
content into the module's `routes/` folder (`:217-267`). `TRACKED_BASENAMES`
(`.gitignore`, `README.md`) are preserved unconditionally. Cleanup walks **only** `(modules)/`
plus the per-segment top-level dirs codegen owns this run — never the rest of `[host]/`, so the
hand-written `[host]/layout.tsx`, `not-found.tsx`, and `[[...slug]]/page.tsx` are safe.

> **Drift:** `architecture.mdx#7 (line 824)` tells you to hand-add re-export files under
> `apps/web/app/s/[host]/(modules)/...`. **Do not** — that tree is codegen-owned and
> gitignored; hand-adding throws on the next run. `tenant-routing.mdx` and the in-tree README
> are correct.

### The three CI drift checks

All three re-run the pure builders in memory, never write disk, and exit non-zero on mismatch
pointing at `pnpm modules:sync`:

- **`modules:check-mount-paths`** (`check-mount-paths.ts:27-47`) — byte-compares regenerated
  `mount-paths.ts` vs committed.
- **`modules:check-vercel-json`** (`check-vercel-json.ts:27-47`) — byte-compares `vercel.json`.
- **`modules:check-module-routes`** (`check-module-routes.ts:58-154`) — (a) manifest invariants:
  `mountPath` unique across modules, page/layout patterns unique within a module, every
  declared non-root layout must cover ≥1 page (else "orphan layout"); (b) on-disk drift:
  every desired file must exist & match, flags `missing`/`out of date`/`orphan`/
  `non-generated file under (modules)/`.

**Constraints a Farrago module must satisfy:** unique `mountPath`; unique top-level leading
segment (Farrago's three modules must partition `/events`, `/tickets`, `/scan`, `/join`, etc.
carefully); no duplicate page/layout patterns; every layout covers a page; named route exports
must exist; `error` slots require a `routes/client` barrel. Note codegen **throws on top-level
catch-all segments** (`[...x]`/`[[...x]]`, `module-routes-codegen.ts:372-389`).

---

## 3. oRPC procedure ladder + tenant isolation + router composition

The oRPC layer (`packages/orpc/src/procedures.ts`) is a **procedure ladder** on `@orpc/server`:

```
publicProcedure                  no auth, no tenant            (procedures.ts:51)
   └─ authedProcedure            Supabase getUser()            (:87-95)
        └─ tenantProcedure       x-tenant-id + tenant_members  (:108-149)
             └─ moduleProcedure(slug)  tenant_modules enabled  (:190-217)

   ── platformAdminProcedure     authed + profiles.isPlatformAdmin   (:158-173)  [sibling]
   ── publicTenantProcedure      NO auth; tenant from Host header     (:227-259)  [sibling]
```

- **`tenantProcedure`** reads `x-tenant-id` from **headers, never input** (`:110`), verifies a
  `tenant_members` row for `(tenantId, userId)`, throws `forbidden` if absent, attaches
  `{ tenant, member, getTenantModule }`. This is the primary isolation enforcement for the
  authenticated dashboard path.
- **`moduleProcedure(slug)`** is a **factory** (`:190-217`) returning `tenantProcedure.use(...)`
  plus a `tenant_modules` enabled-check; attaches `{ moduleSlug, moduleSettings, ... }`. This is
  the standard surface for module dashboard CRUD.
- **`publicTenantProcedure`** (`:227-259`) has no auth; it resolves tenant from the `Host`
  header via `parseHost(host, ROOT_DOMAIN)` → `resolveTenant(...)` and attaches a tenant but
  **no member**. The non-negotiable rule (`:224-225`, `architecture.mdx:981`): *"Never trust
  client-supplied tenant ids — the host header is the only acceptable source of tenancy for
  unauthenticated traffic."* It is **read-only by convention** — there is no anonymous-write
  precedent anywhere.

### Tenant isolation is the middleware + manual WHERE — NOT RLS

There is **no RLS-bearing per-request DB connection**. Drizzle connects through a single
privileged `DATABASE_URL` pool (`packages/db/src/client.ts:12-19`, `prepare:false`) injected
into every oRPC context (`context.ts:26,59,101`); there is no per-request JWT / `SET ROLE`.
So **the middleware IS the boundary**: the procedure guarantees `context.tenant.id` is
trustworthy, and every handler manually filters `WHERE tenant_id = context.tenant.id`
(e.g. `shows/server/orpc.ts:97,141,160,184,275`). `architecture.mdx:635` concedes the whole
story: *"Public-facing procedures … run with the service role and enforce scoping manually from
the resolved host."* **A single forgotten `eq(table.tenantId, ...)` is a silent cross-tenant
leak** with no backstop — this raises the stakes for money/PII tables → see RLS in
[[05-platform-upgrades]].

> **Drift:** `architecture.mdx:617-635` documents RLS "as a second line of defence" with a
> concrete `auth.uid()`/`tenant_members` policy. **No application/module table has RLS enabled
> and no such policy exists** — `CREATE POLICY` appears only on `storage.objects` (two bucket
> migrations). Tenant isolation is application-layer-only.

### Router composition + the single handler + in-process callers

A module exports a **plain-object router** built from `moduleProcedure(slug)` /
`publicTenantProcedure` (imported via `@modules-fm/module-kit/procedures`, which re-exports from
`@modules-fm/orpc`). `shows`'s router includes a nested `public: { listUpcoming, getBySlug }`
sub-object for visitor reads (`shows/server/orpc.ts:80-339`, `312-338`). Registration is one
import + key in `routers.ts`; merge happens in `packages/router/src/index.ts:30-33`:

```ts
export const appRouter = { ...coreRouter, modules: moduleRouters } as const;
// → modules.shows.create, modules.shows.public.listUpcoming, ...
```

`coreRouter` spreads 12 core routers (`router-core.ts:36-49`). Procedures are invoked **three
ways**:

1. **In-process server callers** for RSC/server actions — `createServerCaller(headers)` /
   `createRouterServerCaller(router, headers)` (`client/server.ts:49-72`), no HTTP;
   `callerForTenant()` stamps `x-tenant-id` from the user's first `tenant_members` row
   (`caller-helpers.ts:89-116`).
2. **HTTP RPC client** for client components — `RPCLink` to `/api/orpc` + TanStack Query
   (`apps/web/app/orpc.ts:24-29`).
3. **One** Next route handler — `apps/web/app/api/orpc/[[...orpc]]/route.ts:14-18` binds
   `createRequestHandler(appRouter)` (an `RPCHandler`). **This handler speaks the oRPC RPC
   protocol and 404s unmatched paths — it cannot take a raw-body Stripe webhook.** That is the
   core reason a generic webhook dispatcher is unavoidable → [[05-platform-upgrades]].

**Errors:** `ORPCError` factories incl. `notImplemented` (`errors.ts:22-44`), used as a
placeholder (e.g. all of `members.invite/updateRole/remove`, `members.ts:44-67`).
**Per-module settings:** core `tenantModules.updateSettings` is a STUB; each module ships its
own `updateSettings` validating its Zod `settingsSchema` and busting cache tags
(`shows/server/orpc.ts:291-308`) — so each Farrago module copies this boilerplate.
**Rate limiting / abuse protection: NONE** anywhere in the request path (the doc's
`domains.add` rate-limit at `architecture.mdx:983` is aspirational) — a real concern for public
checkout/signup.

---

## 4. Tenant routing + custom domains + how Farrago becomes a tenant

Tenancy is resolved **purely from the HTTP `Host` header**, in two stages:

1. **`parseHost(hostname, rootDomain, config?)`** (`packages/tenant/src/host.ts:78-152`) —
   edge-safe (no DB/Node/React), normalises every host shape (root, `<slug>.<root>`,
   `localhost`/`<sub>.localhost`, loopback, dev tunnels, `<slug>---<branch>.vercel.app`
   previews, and custom domains passed through verbatim) to `{kind:'root'}` or
   `{kind:'tenant', host}`. `classifySubdomain` (`:160-166`) enforces the reserved set + slug
   regex (2–32 lowercase alnum+hyphen, `reserved.ts:14-41`).
2. **`resolveTenant(host)`** (`packages/tenant/src/resolve.ts:35-42`) — wraps
   `loadTenantContextByHost` in a per-host `unstable_cache` keyed `['resolve-tenant', host]`,
   tagged **`host:<host>`**, `revalidate: 300`. `loadTenantByHost`
   (`packages/db/src/queries/tenants.ts:21-52`) looks up by `tenants.slug` for `.<root>` hosts,
   else joins `custom_domains` filtered to `status = 'active'`. Returns `null` if no tenant or
   `status !== 'active'` (`:79`); `enabledModules` + `moduleSettings` come from a
   `tenant_modules` join (`:74-88`).

**Middleware** (`apps/web/middleware.ts`): the matcher **excludes `api/`** (`:70-80`) — so
`/api/*` (oRPC + any future webhook/cron route) reaches handlers un-rewritten on any host
("one shared API mount"). On a tenant host it rewrites to `/s/<encodedHost><path>` and
redirects platform-only prefixes (`/dashboard,/admin,/login,/signup,/reset-password,/auth`)
to `/` on the same host (`:61-68,116-131`). Supabase cookie refresh runs **only on root hosts**
(`:132-135,168-196`) — tenant microsites are deliberately public.

**Module routing is NOT guarded in middleware.** Each codegen-emitted module-root `layout.tsx`
does the guard: `resolveTenant(host)` then
`if (!tenant?.enabledModules.includes('<slug>')) notFound()`
(`module-routes-codegen.ts:297-310`, verified on disk at
`apps/web/app/s/[host]/(modules)/shows/layout.tsx:8-20`). `topLevelPages` inline the same guard
per-page (`share/[shareId]/page.tsx:8-16`). Disabling a module busts `host:<host>` and routes
404 immediately.

**Custom domains** (`packages/domains`): `addDomain`/`verifyDomain`/`removeDomain` are
oRPC-callable over a Vercel SDK client (`real.ts`), with an in-memory `StubDomainsClient` gated
by `DEV_STUB_VERCEL=true` (`factory.ts:17-31`) — the local-first precedent for stubbing cloud
deps. `custom_domains` (`core.ts:300-321`) has a globally-unique `domain`, a status enum
(pending/verifying/active/misconfigured/removed), `isApex`, `vercelConfig`. `verifyDomain`
flips to `active` and calls `invalidateTenantByHost` (`operations.ts:292-337`).

**The `tenants` table has NO `type`/`kind`/`category` column** (`core.ts:196-219`) — it's
`id, slug, name, status, primaryDomain, theme, ownerId`. "Artist-centric" is purely copy
(e.g. `not-found.tsx:12`: "No artist site is bound to this address."). So a "promoter/community"
tenant is functionally a normal tenant today; only copy would change (a `tenants.type` enum is
optional and only needed if behaviour must branch — flag for sign-off in [[07-open-questions]]).

### How Farrago becomes a tenant on `events.farrago.club` (zero platform edits)

1. Insert a `tenants` row (`slug: farrago`, an `ownerId` profile) — it serves immediately at
   `farrago.<ROOT_DOMAIN>` because `loadTenantByHost` matches by slug.
2. Call the existing `addDomain` op for `events.farrago.club` — inserts a `custom_domains` row
   (pending), registers with Vercel (or the dev stub), surfaces DNS records; `verifyDomain`
   flips it `active` and the custom-domain join serves it. It's a subdomain so `isApex=false`,
   no www auto-pair fires, and `isOwnedByPlatform` doesn't block it.
3. Enable the three modules by inserting `tenant_modules` rows — the codegen layout guards light
   each module up on `enabledModules.includes(slug)`. **Zero `apps/web` edits.**
4. Public buyer reads ride the existing `publicTenantProcedure` (host-resolved, never
   client-supplied tenant id); `/api/orpc` is middleware-exempt so checkout POSTs and webhooks
   reach handlers with the correct Host on the custom domain.
5. Branding rides `tenants.theme` (shadcn vars → inline `<style>` in
   `s/[host]/layout.tsx:39-155`) and `tenant_settings.preferences` — both JSONB, no migration
   for new keys. Build ticket/email URLs via `getTenantPublicUrl(...)` which prefers
   `primaryDomain` (`host.ts:185-191`).

---

## 5. Auth model — and the pivotal fact: NO end-user/member identity exists

modules.fm uses **Supabase Auth (GoTrue), one shared `auth.users` table**. **Every
authenticated identity is a tenant OPERATOR or a PLATFORM ADMIN.**

- `profiles` is 1:1 with `auth.users`, carrying `isPlatformAdmin` (`core.ts:180-192`).
- Ownership = `tenants.ownerId` + `tenant_members(tenant_id, user_id, role)` where
  `role ∈ {owner, editor, viewer}` (`core.ts:221-239`). `tenants.create` inserts the tenant +
  an `owner` membership in one tx (`tenants.ts:188-228`). The dashboard's "active tenant" =
  the user's **first** `tenant_members` row (DB-arbitrary placeholder, `caller-helpers.ts:21-25`).
- Three authorization seams: platform admin (`isPlatformAdmin`, `platformAdminProcedure`),
  tenant role (`tenant_members.role`, `tenantProcedure`), module gate (`tenant_modules` row,
  `moduleProcedure`).
- `authedProcedure` calls `supabase.auth.getUser()` lazily inside the middleware (`:87-95`) —
  `buildContext` returns `user: null` so public traffic pays no auth hop (`context.ts:94-104`).
  `getUser()` (not `getSession()`) re-validates the JWT and is authoritative.

**The pivotal fact for [[04-memberships-module]]:** there is **no end-user / fan / member /
buyer / subscriber identity**. The only hit in `apps/web/app/s/**` for any such concept is the
layout comment that it *deliberately does NOT mount `AuthProvider` — tenant microsites are
fully public and never read auth state* (`s/[host]/layout.tsx:36-38`). Concretely:

- **Auth cookies are scoped to `modules.fm`/`localhost` (root) only**; middleware refreshes
  sessions only on root hosts and actively **blocks `/login`/`/signup`/`/auth` on tenant hosts**
  by redirecting to `/` (`middleware.ts:61-68,116-135`). A member logging into
  `events.farrago.club` has nowhere to log in and no cookie domain that survives.
- The tenant microsite layout reads no auth and mounts no `AuthProvider`. "My Tickets",
  member-gated free-QR, and member nav all require **auth-aware microsite rendering**, which
  means genuine `apps/web` work — the one justified exception, owned by [[05-platform-upgrades]].
- There is **no scanner/door-staff role primitive** (only owner/editor/viewer + platform admin)
  and **no anonymous-buyer concept** (`publicTenantProcedure` carries no identity).
- Even operator-team invites aren't wired: `members.invite/updateRole/remove` are
  `notImplemented` stubs, blocked on the missing email package + an invite-token table
  (`members.ts:44-67`).

> **Drift:** `architecture.mdx:965` advertises "email/OAuth"; `packages/auth` implements
> **email+password only** (no OAuth wiring). Don't assume OAuth for member login.

**Reusable as-is** for the operator side: Farrago-the-promoter uses the Supabase + `tenant_members(owner)`
+ `moduleProcedure('<slug>')` ladder unchanged. Door staff *could* be modeled as low-friction
`tenant_members(viewer)` with a dashboard-gated `/scan` — but the brief's preferred design is a
module-owned signed scanner cookie/PIN (mirroring Farrago's existing `scannerAction`), which
needs the new procedure tier in [[05-platform-upgrades]]/[[03-ticketing-module]].

---

## 6. DB conventions + storage

### Module table conventions

- Table named `m_<slug>_*` (e.g. `m_shows_shows`, `m_stream_albums`). First column
  `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`, immediately followed by
  `tenant_id uuid NOT NULL` with `.references(() => tenants.id, { onDelete: 'cascade' })`
  (`shows/schema.ts:42-67`). **`tenant_id`, never `ownerId`.**
- Index strategy: `(tenant_id, slug)` UNIQUE for URL routing + per-tenant uniqueness
  (`shows/schema.ts:64`); a `(tenant_id, …)`-leading composite ordering index
  (`m_shows_shows_tenant_order_idx` on `(tenant_id, position, starts_at)`, `:65`).
- `pgEnum` for status/visibility (stream's `visibility` enum `public|private` + app-layer
  filter is the existing "row readable by non-owners" pattern — no RLS needed,
  `stream/schema.ts:65-68`). CHECK constraints used (`m_stream_share_links_target_check`).
- **Loose asset references**: `cover_asset_id` references `assets.id` *by convention, no FK
  declared* — cascade is best-effort at the CRUD layer, orphans accepted (`shows/schema.ts:24-27`).
  Reusable for ticket cover images.
- **Intra-module FKs are fine** (stream's `tracks.album_id → albums.id` cascade,
  `stream/schema.ts:114-116`). **Cross-module FKs are discouraged by convention**
  (`architecture.mdx:615`: "Modules never reference another module's tables directly") — but
  because all modules ship in one package, ticketing importing `events`'s exported Drizzle
  tables **works today** at the package level; governing that coupling (and whether to use real
  cross-module FKs vs loose-uuid refs) is the dependency question in [[05-platform-upgrades]].

### Schema discovery + migrations

- The runtime barrel `packages/db/src/schema/index.ts` re-exports **core only** — it
  **deliberately does NOT import module tables** to avoid a `db → modules` workspace cycle
  (`index.ts:1-21`). drizzle-kit sees module tables via the multi-path `schema` array in
  `drizzle.config.ts:40`: `['./src/schema/index.ts', '../modules/src/schemas.ts']`, read off
  disk so the cycle is sidestepped. Module code queries by importing tables directly from its
  own `schema.ts` (`import { shows } from '../schema'`).
- Migrations: `db:generate` → `db:migrate`/`db:push` locally. SQL files in
  `packages/db/drizzle/` with `meta/_journal.json`; some hand-authored (storage buckets), most
  generated. CI: `migrate-prod.yml` auto-runs `db:migrate` + `modules:sync` on push to `main`
  when schema paths change; `migrate-preview.yml` is manual. **`modules:sync` upserts the
  `modules` catalog row** that is the FK target for `tenant_modules.module_slug` and
  `page_blocks.module_slug`, and the seed throws if it's missing.

> **Drift:** `architecture.mdx:414,613` says the `db` barrel re-exports both core + module
> tables — false; it re-exports core only, module tables are barrelled in `modules/src/schemas.ts`.

### Storage (mature — reuse verbatim)

Two buckets created by **hand-authored Drizzle SQL** (`storage.*` can't be modeled by drizzle-kit):

- **`tenant-assets`** — `public=true`, anonymous SELECT policy; images served by plain
  synthesised URLs `getAssetPublicUrl(key)` (`storage/url.ts:35-44`), path
  `tenants/<tenantId>/<assetId>.<ext>` (`0002_tenant_assets_bucket.sql`).
- **`tenant-audio`** — `public=false`, **no SELECT policy** (the signed-URL `?token=` path
  bypasses object RLS). Served only via short-lived signed URLs minted server-side by
  `signAudioReadUrl(key, ttl)` (`storage/server.ts:90-105`), which lazily builds a singleton
  **service-role** client `getStorageAdmin()` (uses `SUPABASE_SECRET_KEY`, `:36-45`) and returns
  `null` on failure (degrade, never 500). TTL by caller tier: 24h public / 15min authed
  (`stream/server/queries.ts:36-41`); share links use their own 24h.

**Three-step signed upload** (`assets.ts:159-265`): `assets.signUpload` (validate mime+size,
`createSignedUploadUrl`) → client `PUT`s the body direct to Storage → `assets.register` inserts
the row (re-checking the storageKey prefix matches the caller's tenant, `:288-291`). Mime-class
routing picks the bucket; size caps per class (image 10MB / audio 150MB). The generic `assets`
table (`core.ts:419-436`: `id, tenant_id, storage_key, mime_type, size_bytes, width, height`) is
**already general enough to hold PDFs/QR PNGs**.

**The tokenised-anonymous-access pattern (the QR-ticket blueprint).** `m_stream_share_links`
(`stream/schema.ts:183-221`): **the random-UUID primary key IS the URL token and IS the auth**
(~122 bits, not enumerable). Columns: `tenant_id`, `scope` enum, nullable target ids with a
CHECK, `expires_at`, `access_count`, `last_accessed_at`, `revoked_at`. The `/share/[shareId]`
resolver (`SharePage.tsx:35-77`, `share-links.ts:45-180`) validates exists + not-revoked +
not-expired, **404s identically on every failure** (so state can't be enumerated), bumps the
access counter fire-and-forget, **bypasses visibility entirely (possession is the auth)**, and
hands back signed URLs — calling the helpers **directly, not through oRPC**. This maps ~1:1 to
"scan QR → validate ticket token → mark used"; ticketing reuses it verbatim
(random-UUID-PK-as-token + `used_at`/`scanned_at`/`expires_at`/counter + separate-write bump).

---

## 7. The `shows` module — the full-feature exemplar

Every Farrago module copies `shows` (the events module *is* `shows` evolved in place — see
[[02-events-module]]). It demonstrates the complete seven-part shape end-to-end:

- **Manifest** (`shows/manifest.ts`): `category: 'events'`, `routes.mountPath: '/shows'`
  with `pages` (incl. `loading`/`error`), `blocks: ['upcoming-shows','featured-show']`,
  `server.orpc: true`, `schema.prefix: 'm_shows_'`, `settings: true`.
- **Table** `m_shows_shows` (`schema.ts:42-67`): `id`, `tenant_id` (FK cascade), `slug`,
  `title`, `starts_at`, `ends_at`, `venue`, `city`, `country`, `description` (markdown),
  `ticket_url` (single external link — **this is what events removes**, hanging ticket tiers off
  `event.id` via ticketing instead), `cover_asset_id` (loose ref, no FK),
  `position int default 0` (dnd reorder), timestamps; unique `(tenant_id, slug)` +
  `(tenant_id, position, starts_at)`.
- **Two-tier reads**: `server/queries.ts` (direct Drizzle in `unstable_cache` for SSR loaders +
  block loaders, bypassing oRPC) **and** `server/orpc.ts` — `moduleProcedure('shows')` CRUD +
  `reorder` + `updateSettings` + a nested `public: { listUpcoming, getBySlug }`
  (`publicTenantProcedure`) sub-router. Both tiers share one query layer parameterised by a
  `tier` argument controlling the visibility predicate + (for stream) signed-URL TTL — copy this.
- **Dashboard** (`dashboard/Manager.tsx`, `Settings.tsx`): CRUD + `@dnd-kit` reorder +
  `AssetPicker` + `datetime-local` + markdown; Settings persists timezone/showPastShows/
  defaultDescription to `tenant_modules.settings` via the module's own `updateSettings`. Both
  mount through the **generic** `/dashboard/modules/[moduleSlug]/page.tsx:29-139`
  (`getModule(slug)` → `mod.dashboard.Manager/Settings`) — **no `apps/web` edit per module**.
- **Blocks** `upcoming-shows` + `featured-show`: pure `Render` from a `data` prop; server loader
  in `server-loaders.ts` + client `useData` for live builder preview. Blocks appear in the
  palette automatically (built from `MODULE_REGISTRY` ∩ enabled set,
  `pages/[pageId]/page.tsx:70`).

The richer **`stream`** module (private buckets, share-link tokens, two-tier reads with TTL,
3-tab data-heavy Manager) is the structural exemplar specifically for **ticketing** — see
[[03-ticketing-module]]; the storage/token mechanics are covered in §6 above.

---

## What's missing for commerce / identity → [[05-platform-upgrades]]

The foundation above is solid for content modules. Everything Farrago's commerce + identity
layer needs is genuinely greenfield. The full design (with sign-off flags) lives in
[[05-platform-upgrades]]; the verified gaps are:

1. **Inter-module dependencies — none exist.** No `dependsOn` field, no sync/enable-time
   validation. ticketing→events and membership→ticketing+events are unexpressible. *(blocker)*
2. **Anonymous-buyer write tier — none exists.** `publicTenantProcedure` is read-only by
   convention; `tenant`/`moduleProcedure` require a logged-in operator. Anonymous checkout needs
   a new `publicTenantMutationProcedure` (host-resolved, idempotent, rate-limited). *(blocker)*
3. **End-user / member identity — none exists.** No member accounts, microsites are public, auth
   cookies are root-host-only, middleware blocks login on tenant hosts, the `s/[host]` layout
   reads no auth. The biggest gap; the only justified `apps/web` change. *(blocker for memberships)*
4. **Payments — entirely greenfield.** No Stripe SDK, no Connect model, no checkout, no money/
   idempotency columns or webhook-dedupe table. Needs a `packages/payments` (mirroring
   `packages/domains` + a `DEV_STUB_STRIPE`) and a merchant-model decision (Connect vs
   platform-as-MoR vs hybrid). *(needs sign-off)*
5. **Email — greenfield.** No `@modules-fm/email`; `members.invite` is blocked on it. Needs a
   `packages/email` (Resend prod / Mailpit `:54324` dev). *(needs sign-off)*
6. **Webhook + cron dispatchers — the unavoidable generic `apps/web` additions.** `/api/orpc`
   can't take raw-body Stripe webhooks; `server.webhooks` is declared-but-unwired and
   `/api/cron/[jobSlug]/route.ts` doesn't exist. Needs one generic webhook dispatcher (verify
   sig, resolve tenant from Stripe metadata **not Host**, dispatch to a module handler) + the
   missing cron consumer. *(generic, one-time, justified)*
7. **QR / PDF — greenfield.** No QR/PDF libs; reuse the private-bucket + signed-URL storage with
   a new `tenant-tickets` bucket; run generation server-side in the webhook mint flow (no edge
   functions exist in modules.fm). *(module-local first)*
8. **RLS + rate limiting — absent.** No RLS on app tables, no rate limiting anywhere. Money/PII
   tables raise the stakes — recommend real RLS for new ticketing/membership tables (or an
   explicit accept) + rate-limiting the public checkout/signup endpoints. *(needs sign-off)*

---

## Open questions (feed [[07-open-questions]])

- **Tenant kind:** add a `tenants.type` enum (artist|community|promoter) to branch dashboard/
  defaults, or keep it cosmetic copy only? (No migration needed if cosmetic.)
- **Cross-module reads:** sanction direct cross-package Drizzle imports (works today) governed by
  a `dependsOn` declaration, or build a typed module-service/loader registry?
- **Dependency enforcement location:** `tenantModules.enable` lives in `packages/orpc`, which
  can't import `packages/modules` — so the dependency graph must be read from the
  `modules.capabilities` JSONB, not the TS registry. Cascade-enable or refuse?
- **Webhook tenant resolution:** confirmed it must come from Stripe metadata / the Connect
  account, **not** Host — so the dispatcher needs a tenant-resolution path that bypasses
  `publicTenantProcedure`'s Host assumption.
- **Member auth cookies:** root-hosted login with cross-subdomain cookies, or a per-tenant member
  auth surface (middleware currently blocks `/login` on tenant hosts)? Same Supabase
  `auth.users` (members = users with a membership row but no `tenant_members`) or a separate
  instance?
- **Door scanner:** real Supabase `tenant_members(viewer)` accounts vs a module-owned signed
  scanner cookie/PIN (the brief's preferred mirror of Farrago's `scannerAction`).
- **RLS for money tables:** enforce real RLS (requires a non-service-role connection + session
  context that doesn't exist today) or explicitly accept app-layer scoping?
