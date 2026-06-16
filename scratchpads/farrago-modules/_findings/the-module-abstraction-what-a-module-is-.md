# The Module Abstraction — what a module is and how it's declared (packages/module-kit + the manifest)

## Summary
A module in modules.fm is a self-contained feature pack declared entirely inside `packages/modules/src/<slug>/` and registered in code via `defineModule(...)`. Its authored contract has two halves: a static `Manifest` (slug, version, name, category, optional description/iconUrl, and a `capabilities` object) plus a runtime `ModuleExport` (blocks map, optional oRPC router, optional Zod settings schema, optional dashboard Manager/Settings components). The authoritative `capabilities` shape lives in `@modules-fm/db/schema/core.ts` (the `modules.capabilities` JSONB column type) and is re-exported through `@modules-fm/module-kit` so authors share one shape; capabilities can declare `blocks`, `routes` (mountPath + layouts/pages/topLevelPages), `server` (orpc/webhooks/cron), `schema.prefix`, and `settings`. Modules become real Next.js routes via filesystem codegen (`pnpm modules:sync`) that materialises shim `layout.tsx`/`page.tsx`/`loading.tsx`/`error.tsx` files under `apps/web/app/s/[host]/(modules)/<mountPath>/` from the manifest — so adding a module needs zero hand-edits in `apps/web`. The dashboard mounts a module's `Manager`/`Settings` purely by looking the module up in `MODULE_REGISTRY` (`getModule(slug)`), and per-tenant settings flow through `defineModule.settingsSchema` + the module's own `updateSettings` oRPC procedure into the `tenant_modules.settings` JSONB. CRITICAL FINDING: there is NO mechanism anywhere for a module to declare a dependency on another module — the manifest/capabilities type has no such field and the registry/codegen does no dependency resolution; this is a hard gap for Farrago's ticketing→events and membership→ticketing+events needs. Several declared capabilities (`server.webhooks`, `server.cron`) and the documented `/api/modules/.../webhooks` + `/api/cron` route handlers do NOT exist in code yet — they only feed `vercel.json` codegen and a dashboard badge, making payments/webhooks/jobs effectively greenfield.

## Doc/code drift
- architecture.mdx §5 (line ~558-568) types ModuleCapabilities.routes as just `{ mountPath: string }` — stale; the real type in packages/db/src/schema/core.ts:85-126 adds layouts, pages, and topLevelPages.
- architecture.mdx §4 (line 396-400) and tenant-routing.mdx §'Route handlers' document `/api/modules/[moduleSlug]/webhooks/[hookSlug]/route.ts` and `/api/cron/[jobSlug]/route.ts` as existing route files; neither exists — apps/web/app/api only has orpc/[[...orpc]] and debug-trace.
- architecture.mdx:725, modules.mdx:500, tenant-routing.mdx:63 call the route generator `pnpm modules:codegen`; the canonical/primary entry is `pnpm modules:sync` (packages/modules/scripts/sync.ts) which performs route codegen + mount-paths + vercel.json + catalog upsert. `modules:codegen` is a separate narrower script.
- modules.mdx:544-549 shows packages/db/src/schema/index.ts doing `export * from '@modules-fm/modules/shows/schema'`; the real index.ts only does `export * from './core'` and routes module tables through packages/modules/src/schemas.ts (a circular-import note is at schema/index.ts:6).
- modules.mdx:558-561 settingsSchema omits the real `defaultDescription` field (shows/settings.ts:34); modules.mdx:483 shows an `iconUrl` for shows that the real manifest omits. Minor field-level drift.
- architecture.mdx:683 / modules.mdx registry examples show `MODULE_REGISTRY = { shows, hero, links }`; the real registry (registry.ts:29-34) also includes `stream`, and the docs' 'first three' framing predates the shipped stream module.

## Detailed findings
## 1. The module manifest type/shape (every field, required vs optional)

Two type families define a module. Both are type-only re-exports from the kit barrel `@modules-fm/module-kit` (`packages/module-kit/src/index.ts:39-41`).

### `Manifest` (authored in `manifest.ts`) — `packages/module-kit/src/types.ts:144-160`
- `slug: string` — REQUIRED. Kebab-case, unique across the platform. Stored on `page_blocks.module_slug`.
- `version: number` — REQUIRED. Bumped only on breaking block-schema changes; snapshotted into `page_blocks.module_version` for `runMigrations`.
- `name: string` — REQUIRED.
- `description?: string` — OPTIONAL.
- `category: string` — REQUIRED. e.g. `'content'`, `'events'`, `'commerce'`. Drives admin grouping.
- `iconUrl?: string` — OPTIONAL. Absolute path served from the platform.
- `capabilities: Capabilities` — REQUIRED (the discriminator the whole system reads).

The manifest is authored as `... as const satisfies Manifest` so literal types (slug/category) propagate (`shows/manifest.ts:67`, `hero/manifest.ts:28`).

### `Capabilities` = `ModuleCapabilities` — authoritative in `packages/db/src/schema/core.ts:85-126`
- `blocks?: string[]` — OPTIONAL. List of block slugs the module ships (must match keys in `ModuleExport.blocks`).
- `routes?: { mountPath; layouts?; pages?; topLevelPages? }` — OPTIONAL.
  - `mountPath: string` — REQUIRED inside routes. URL prefix on every tenant host (e.g. `/shows`). A module with only `mountPath` and no `pages` reserves the prefix without generating shims (v1 placeholder).
  - `layouts?: ModuleRouteLayout[]` — each `{ pattern, export, loading?, error? }` (`core.ts:63-68`).
  - `pages?: ModuleRoutePage[]` — each `{ pattern, page, loading?, error? }` (`core.ts:78-83`). `page`/`export`/`loading`/`error`/`layout export` are all NAMED EXPORTS from the module's `routes/index.ts` barrel (or `routes/client.ts` for error boundaries).
  - `topLevelPages?: ModuleRoutePage[]` — pages mounted at the TENANT ROOT (outside `(modules)/`), e.g. stream's `/share/<id>`. The leading segment is auto-added to `RESERVED_MOUNT_PATHS`; two modules claiming the same segment is a sync-time error (`module-routes-codegen.ts:171-177`).
- `server?: { orpc?; webhooks?; cron? }` — OPTIONAL.
  - `orpc?: boolean` — declares the module ships an oRPC router (wired separately in `routers.ts`).
  - `webhooks?: string[]` — DECLARED BUT UNWIRED (see gaps).
  - `cron?: { slug; schedule }[]` — feeds `vercel.json` codegen only; no runtime handler exists.
- `schema?: { prefix: string }` — OPTIONAL. Table-name prefix convention (e.g. `m_shows_`). Purely a naming convention — codegen does nothing with it; the actual table registration is via `schemas.ts` re-export.
- `settings?: boolean` — OPTIONAL. Flags that the module has per-tenant settings.

NOTE: `mount path` (singular) is `routes.mountPath`. There is no separate top-level "mount path" field on the manifest.

### `ModuleExport<TSettings>` (default export of `index.ts`) — `packages/module-kit/src/types.ts:195-213`
- `manifest: Manifest` — REQUIRED.
- `blocks: Record<string, BlockDef<any>>` — REQUIRED (may be empty for routes-only, but every example has at least one). Keyed by block slug; must match `capabilities.blocks`.
- `orpcRouter?: unknown` — OPTIONAL, typed `unknown` deliberately (oRPC router generics are too deep to pin). IMPORTANT: shows/stream do NOT actually populate this field on the export (`shows/index.ts:25-34` explains why — it would drag server-only imports into client bundles). Instead routers are wired via the SEPARATE `packages/modules/src/routers.ts` server-only barrel.
- `settingsSchema?: ZodType<TSettings, ZodTypeDef, unknown>` — OPTIONAL. Asymmetric input/output allowed (defaults fill missing keys).
- `dashboard?: { Manager?; Settings? }` — OPTIONAL (`ModuleDashboardSlots`, `types.ts:179-182`). `Settings` receives `{ initialSettings?: unknown }`.

`defineModule`/`defineBlock` (`packages/module-kit/src/define.ts`) are runtime identity functions purely for inference.

## 2. The BLOCK manifest/type — `BlockDef<TConfig>` (`packages/module-kit/src/types.ts:98-132`)
- `slug: string` — kebab-case, unique per module, stored in `page_blocks.block_slug`.
- `name: string` — palette label.
- `schema: ZodType<TConfig>` — REQUIRED. Validated at write-time (oRPC) AND read-time (render). MUST be SYMMETRIC (input == output) — no `.default()`/`.optional()` (`shows/blocks/upcoming-shows/schema.ts:1-16` comments). Defaults go on `default`, not the schema.
- `default: TConfig` — REQUIRED. Initial config inserted when a block is dropped.
- `Render: ComponentType<BlockRenderProps<TConfig>>` — REQUIRED. SERVER component. Receives `{ config, tenant, data? }`. `config` is pre-parsed; `data` is `unknown` (cast inside Render) and supplied by an optional server loader.
- `Editor: ComponentType<BlockEditorProps<TConfig>>` — REQUIRED. CLIENT component. Receives `{ config, onChange }` (controlled value).
- `useData?: (config, tenant) => unknown` — OPTIONAL client hook. Lets data-driven blocks render live in the builder canvas/preview without a server round-trip; mirrors the server loader. Must obey Rules of Hooks (`shows/blocks/upcoming-shows/useData.ts`).

A block reaches the oRPC client (for `useData` / Editor pickers) via `useModuleOrpc()` from `@modules-fm/module-kit/orpc-context` (`orpc-context.tsx`), provided once at the dashboard layout. There is NO server loader field on `BlockDef` itself — server loaders are registered SEPARATELY in `packages/modules/src/server-loaders.ts` (`SERVER_BLOCK_LOADERS`), keeping DB imports off the client path.

Block-config migrations live in `packages/module-kit/src/versioning.ts` (`Migration`, `defineMigration`, `runMigrations`).

## 3. How a module exposes routes → real Next.js routes
Declared in `manifest.capabilities.routes`. The codegen `pnpm modules:sync` (`packages/modules/scripts/sync.ts`) calls `writeModuleRouteFiles()` (`module-routes-codegen.ts:208`) which:
- For each module with `routes.pages`, writes a module-root `layout.tsx` carrying the tenant guard: `resolveTenant(host)` then `if (!tenant?.enabledModules.includes('<slug>')) notFound()` (`module-routes-codegen.ts:280-312`).
- Writes a `page.tsx` per page as a thin `export { <page> as default } from '@modules-fm/modules/<slug>/routes'` (`renderPage`, `:321-326`).
- `loading`/`error` slots emit `loading.tsx`/`error.tsx`; error.tsx is forced `'use client'` and re-exports from `<slug>/routes/client` to avoid dragging server code into the client bundle (`renderSegmentExtras`, `:401-437`; mirrored by `shows/routes/client.ts`).
- `topLevelPages` materialise under `[host]/<pattern>/page.tsx` (outside `(modules)/`) each inlining its own tenant+enabled guard with dynamic-segment param typing (`renderTopLevelPage`, `:339-362`).
- Orphan files are pruned, but only if they start with `GENERATED_HEADER` (`:36-37`) — hand-written files throw rather than being deleted. `TRACKED_BASENAMES` (`.gitignore`, `README.md`) are preserved.
The generated `(modules)/` tree is GITIGNORED except `.gitignore`/`README.md` (`apps/web/app/s/[host]/(modules)/.gitignore`). Next.js routing precedence (static beats catch-all) makes `/shows/abc` hit the generated shim while `/about` falls through to the builder catch-all (`architecture.mdx:403`).

## 4. Dashboard + settings contract (no apps/web edits)
The dashboard module-detail page (`apps/web/app/(platform)/dashboard/(shell)/modules/[moduleSlug]/page.tsx`) is GENERIC: it calls `getModule(moduleSlug)` (`:29`), pulls `mod.dashboard?.Manager` / `mod.dashboard?.Settings` (`:49-50`), and renders them — `<Manager />` prop-less (`:124`), `<Settings initialSettings={enabledRow?.settings} />` (`:139`). So a module contributes admin UI purely by populating `dashboard` in its export; no apps/web changes needed. `CapabilityBadges` (`_components/capability-badges.tsx`) derives pills from `manifest.capabilities`. Per-tenant settings: `defineModule.settingsSchema` (Zod) → snapshotted to JSON Schema at sync time (`sync.ts:104-106`) → the Settings panel parses `initialSettings` locally and saves via the module's OWN `modules.<slug>.updateSettings` oRPC procedure (`shows/server/orpc.ts:291-308`), which writes `tenant_modules.settings` and busts cache tags. Core `tenantModules.updateSettings` is intentionally a STUB — each module validates its own settings to avoid orpc→modules dep cycle (`architecture.mdx:906`).

The registry → DB bridge: `MODULE_REGISTRY` (`packages/modules/src/registry.ts:29-34`) is the single source of truth; `sync.ts` upserts one `modules` catalog row per entry with `capabilities`, `blockSchemas` (Zod→JSON Schema), and `settingsSchema` snapshot.

## 5. CRITICAL: inter-module dependency mechanism — DEFINITIVELY ABSENT
Grep across `packages/module-kit/src`, `packages/modules/src`, and `core.ts` for `depends|requires|dependsOn|needs|requiredModules|moduleDeps|prerequisite` returns ZERO matches in type/manifest code. Confirmed by reading:
- `Manifest` (`types.ts:144-160`) — no dependency field.
- `ModuleCapabilities` (`core.ts:85-126`) — no dependency field.
- `ModuleExport` (`types.ts:195-213`) — no dependency field.
- The registry (`registry.ts`) and route/mount-path/vercel codegen do NO dependency resolution, ordering, or validation between modules.

Where such a field would naturally live: a new optional `dependsOn?: string[]` (or richer `{ slug, minVersion }[]`) on `ModuleCapabilities` in `core.ts:85` (so it persists into the `modules.capabilities` JSONB) AND surfaced on `Manifest`. The registry/sync would then need to: (a) validate every declared dependency slug exists in `MODULE_REGISTRY` at sync time (topological check, cycle detection), (b) the per-tenant ENABLE path (`tenantModules.enable`, today in core orpc) would need to refuse enabling a module whose dependencies aren't enabled, or cascade-enable them, and (c) `moduleProcedure(slug)` / the route guard `enabledModules.includes(slug)` would need to additionally assert dependency modules are enabled. None of this exists today. Cross-module data access today is only possible by a module directly importing another module's Drizzle tables/queries (e.g. ticketing importing `@modules-fm/modules/shows/schema`), which works at the package level but is invisible to the manifest/registry and unenforced at enable-time.

## Doc/code drift found
- `architecture.mdx:558-568` shows `ModuleCapabilities.routes` as just `{ mountPath: string }` — STALE. Real type (`core.ts:85-126`) has `layouts`, `pages`, `topLevelPages`.
- `architecture.mdx:725-726`, `modules.mdx:500-505`, `tenant-routing.mdx:63` reference `pnpm modules:codegen` as the route generator and say the `(modules)/` tree is gitignored. The PRIMARY entry is `pnpm modules:sync` (`sync.ts`) which calls route codegen + mount-paths + vercel.json + catalog upsert; `modules:codegen` is a separate script (`scripts/codegen.ts`). The gitignore claim IS correct for `(modules)/`. Minor terminology drift.
- `architecture.mdx:396-400` documents `/api/modules/[moduleSlug]/webhooks/[hookSlug]/route.ts` and `/api/cron/[jobSlug]/route.ts` route handlers. These DO NOT EXIST — `apps/web/app/api/` contains only `orpc/[[...orpc]]` and `debug-trace`. The doc even hedges "(not used by MVP modules)" but presents them as existing files. `server.cron` only feeds `vercel.json` codegen (`vercel-json-codegen.ts:33-41`); `server.webhooks` only feeds a dashboard badge (`capability-badges.tsx:16`). Both are declared-but-unimplemented.
- `modules.mdx:558-561` shows a simplified `settingsSchema` (timezone + showPastShows) vs the real one which adds `defaultDescription` (`shows/settings.ts:34`). Minor.
- `modules.mdx:483` / `architecture.mdx` show `iconUrl: '/module-icons/shows.svg'` for shows; the real `shows/manifest.ts` omits `iconUrl`. Minor.
- `schema/index.ts` real content (`:20`) does `export * from './core'` but does NOT directly `export * from '@modules-fm/modules/shows/schema'` as `modules.mdx:544-549` shows — module tables are instead aggregated through `packages/modules/src/schemas.ts` and a comment at `schema/index.ts:6` notes importing schemas there would be circular. Drift in the documented wiring path.

## Reuse for Farrago
The events module (evolving `shows`) is a near-perfect template and already exists at `packages/modules/src/shows/` — Farrago events can extend the same manifest+blocks+routes+server+settings+dashboard skeleton in place (it already declares `category: 'events'`, `mountPath: '/shows'`, `m_shows_` tables, blocks `upcoming-shows`/`featured-show`, and a full CRUD oRPC router). Ticketing and membership each become new folders under `packages/modules/src/<slug>/` following the identical seven-part shape (manifest, blocks, routes, server/orpc, schema, settings, dashboard, index) and adding one line to `MODULE_REGISTRY`, one line to `routers.ts` (if they ship a router), one line to `schemas.ts` (per owned table), and running `pnpm modules:sync` — which auto-generates their tenant routes, reserves their mount paths, and upserts catalog rows with ZERO apps/web hand-edits. Public visitor-facing surfaces (a public events listing, a ticket-status page) use the existing `publicTenantProcedure` (host-resolved, no auth) exactly as shows' `public.listUpcoming`/`getBySlug` do. The dashboard door-scanner / guestlist / Manager UIs slot into `dashboard.Manager`, and per-tenant config (Stripe account id, ticket fee %, membership tiers) slots into `settingsSchema` + `dashboard.Settings`, reusing the generic module-detail page and the `useModuleOrpc()` client context. Cross-module data reads (ticketing reading an event row, membership reading a ticket) can be done today by directly importing the sibling module's exported Drizzle tables/queries from `@modules-fm/modules/<slug>/schema`, which the monorepo already supports. The `topLevelPages` capability gives short branded URLs (e.g. `/tickets/<id>`, `/join`) like stream's `/share/<id>`. Block-config versioning (`runMigrations`) is ready for evolving ticket/membership block schemas. `server.cron` already feeds `vercel.json` codegen, and the schema/JSON-snapshot pipeline means the page-builder can render new ticketing/membership blocks immediately after sync.

## Gaps for Farrago
- INTER-MODULE DEPENDENCIES (hard blocker): no manifest/capabilities/registry field for one module to depend on another. Needs a new optional `dependsOn?: string[]` (or `{slug,minVersion}[]`) on `ModuleCapabilities` (core.ts:85) + `Manifest`, plus sync-time validation (existence + cycle detection over MODULE_REGISTRY) and enable-time enforcement so enabling ticketing requires events, and membership requires ticketing+events. Today nothing prevents enabling ticketing without events.
- AUTHENTICATED-BUT-NON-MEMBER / ANONYMOUS BUYER FLOW (hard gap): the procedure ladder only has publicProcedure -> authedProcedure (requires a Supabase auth user who is a tenant MEMBER via tenantProcedure) and a separate no-auth publicTenantProcedure. There is NO tier for a fan/customer who is authenticated against the tenant site but is NOT a tenant operator, and publicTenantProcedure is read-only by convention with no CSRF/rate-limit/idempotency story for writes. Anonymous ticket purchase and member login both need new procedure tiers and likely a separate end-customer identity/session model distinct from operator auth.
- WEBHOOK ROUTE CONTRIBUTION (greenfield): `server.webhooks` capability is declared but UNWIRED — no /api/modules/[slug]/webhooks/[hookSlug]/route.ts handler exists (only documented). Stripe checkout/connect webhooks need: a real route handler that dispatches to a module-declared handler, raw-body access for signature verification, and a registry mapping slug+hookSlug -> handler. None exists.
- BACKGROUND JOBS / CRON (partial): `server.cron` feeds vercel.json codegen (vercel-json-codegen.ts) but there is NO /api/cron/[jobSlug]/route.ts handler and no module->job dispatch registry. Ticket-email retries, membership renewal reconciliation, and abandoned-cart cleanup need a runtime cron dispatcher.
- GENERIC API/ROUTE-HANDLER CONTRIBUTION: modules can only contribute oRPC procedures and page routes. There is no manifest capability for arbitrary REST/route.ts handlers (needed for Stripe redirect/return URLs, QR-scan endpoints, PDF download endpoints) — tenant-routing.mdx lists `route.ts` handlers as a DEFERRED capability.
- PAYMENTS / STRIPE INFRA (entirely greenfield): no Stripe SDK, Connect account model, checkout-session creation, or payment-state tables anywhere in the repo. The shows module's `ticketUrl` is just an external link. Needs a shared payments package or per-module Stripe wiring plus a place to store the tenant's connected Stripe account (likely tenant_modules.settings or a new core column).
- EMAIL DELIVERY (greenfield): no email/React-Email/transactional-send infra in the repo. Ticket emails and membership receipts need a shared email surface (the architecture table lists 'email templates' as a Server surface but no code implements it).
- QR / PDF GENERATION (greenfield): no QR-code or PDF libraries/utilities present. Ticket QR codes, PDF tickets, and the door scanner are net-new.
- SETTINGS UPDATE IS PER-MODULE BOILERPLATE: core tenantModules.updateSettings is a stub, so each new module (ticketing, membership) must reimplement its own updateSettings oRPC procedure + cache-bust, copying the shows pattern.
- CROSS-MODULE TABLE COUPLING IS UNGOVERNED: ticketing importing events' tables and membership importing ticketing's tables works at the package level but is invisible to the manifest, has no FK-cascade story across module-owned prefixes, and no enable-ordering guarantee — closely tied to the missing dependency mechanism.

## Open questions
- Is end-customer (fan/buyer) identity intended to reuse Supabase Auth (auth.users + a new non-operator membership type) or a separate auth system? This determines whether membership 'member login' can layer onto authedProcedure or needs a new tier.
- For ticketing->events table access, is the intended pattern direct cross-package Drizzle imports (already works) or a new sanctioned cross-module query API? The dep-boundary discussions referenced in scratchpads (mvp-surfaces/update_03.md) suggest the team is wary of cross-package reaches.
- Will inter-module dependencies be enforced at enable-time (cascade-enable / refuse) in the existing core tenantModules.enable procedure, and does that procedure live in packages/orpc (which can't import modules) — implying the dependency graph must be read from the modules.capabilities JSONB rather than the TS registry?
- Should webhook handlers be oRPC procedures or raw Next route.ts (Stripe needs raw body for signature verification, which oRPC's parsing would interfere with)?
- Is the door scanner a dashboard Manager surface (operator-authed) or a public top-level route with its own scoped auth?

## Citations
- `packages/module-kit/src/types.ts:144-160` — Manifest type: slug/version/name/category required, description/iconUrl optional, capabilities required
- `packages/module-kit/src/types.ts:195-213` — ModuleExport shape: manifest, blocks, optional orpcRouter (typed unknown), settingsSchema, dashboard
- `packages/module-kit/src/types.ts:98-132` — BlockDef: slug/name/schema/default/Render/Editor required, useData optional; schema must be symmetric
- `packages/db/src/schema/core.ts:85-126` — Authoritative ModuleCapabilities shape: blocks, routes(mountPath/layouts/pages/topLevelPages), server(orpc/webhooks/cron), schema.prefix, settings
- `packages/db/src/schema/core.ts:63-83` — ModuleRouteLayout and ModuleRoutePage field shapes
- `packages/module-kit/src/define.ts:34-49` — defineModule/defineBlock are runtime identity functions for inference
- `packages/modules/src/shows/index.ts:25-46` — orpcRouter is intentionally NOT exposed on the module export to keep server code out of client bundles; wired via routers.ts instead
- `packages/modules/scripts/module-routes-codegen.ts:280-437` — Route codegen writes layout.tsx with resolveTenant + enabledModules guard and thin page.tsx re-exports; error.tsx forced client + routes/client barrel
- `packages/modules/scripts/module-routes-codegen.ts:162-189` — topLevelPages materialise outside (modules)/ with per-page guard; duplicate leading segments are a sync-time error
- `apps/web/app/s/[host]/(modules)/.gitignore:1-12` — Generated (modules)/ tree is gitignored except .gitignore and README.md
- `apps/web/app/(platform)/dashboard/(shell)/modules/[moduleSlug]/page.tsx:29-139` — Dashboard detail page is generic: getModule(slug) then renders mod.dashboard.Manager/Settings without apps/web edits per module
- `packages/modules/src/shows/server/orpc.ts:291-308` — Per-tenant settings saved via module's own updateSettings procedure into tenant_modules.settings; core tenantModules.updateSettings is a stub
- `packages/modules/src/registry.ts:29-45` — MODULE_REGISTRY is the single source of truth keyed by slug; getModule narrows to ModuleExport|undefined
- `packages/modules/scripts/sync.ts:96-168` — sync.ts upserts catalog rows, snapshots block + settings Zod to JSON Schema, regenerates mount-paths, vercel.json, and route shims
- `packages/modules/scripts/vercel-json-codegen.ts:33-41` — server.cron feeds vercel.json codegen only
- `apps/web/app/(platform)/dashboard/(shell)/modules/_components/capability-badges.tsx:13-19` — server.webhooks only feeds a dashboard capability badge
- `apps/web/app/api` — No /api/cron or /api/webhooks route handlers exist; only orpc and debug-trace under apps/web/app/api
- `packages/orpc/src/procedures.ts:190-249` — oRPC procedure ladder: publicProcedure -> authedProcedure (Supabase auth) -> tenantProcedure (x-tenant-id membership) -> moduleProcedure(slug) (module-enabled); publicTenantProcedure is a no-auth host-resolved branch
- `apps/docs/content/docs/architecture.mdx#5-database-schema` — DRIFT: architecture.mdx ModuleCapabilities.routes shown as just {mountPath} — missing layouts/pages/topLevelPages
- `apps/docs/content/docs/architecture.mdx#4-routing-middleware` — DRIFT: docs document /api/modules/.../webhooks and /api/cron route handlers as files that exist
- `packages/module-kit/src/types.ts:144-213` — No dependency field in manifest/capabilities/export; grep for depends/requires/dependsOn returns nothing in type code
- `packages/modules/src/schemas.ts:19-24` — Module-owned tables are aggregated via packages/modules/src/schemas.ts (pgTable-only re-exports), not directly from schema/index.ts
