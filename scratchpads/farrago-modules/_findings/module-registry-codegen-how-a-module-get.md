# Module Registry + Codegen — how a module gets wired into the shell automatically (modules:sync / modules:codegen / check scripts)

## Summary
A module is registered by exactly one hand-edit: importing its default export into the `MODULE_REGISTRY` object in `packages/modules/src/registry.ts` (plus, if it has an oRPC router, one line in `routers.ts`, and if it has Drizzle tables, one line in `schemas.ts`). Everything the shell needs is then derived from each module's `manifest.capabilities` by codegen: `pnpm modules:codegen` (DB-free) regenerates `packages/modules/src/mount-paths.ts`, `apps/web/vercel.json`, and the entire route-shim tree under `apps/web/app/s/[host]/(modules)/<mountPath>/` (plus top-level pages under `apps/web/app/s/[host]/<segment>/`); `pnpm modules:sync` runs the same codegen PLUS Drizzle migrations and the `modules` catalog upsert (with Zod→JSON-Schema snapshots). The generated route tree is fully owned by codegen (gitignored, guarded by a `GENERATED_HEADER` so the codegen refuses to delete hand-written files), which is precisely what makes "add a module without touching apps/web" true. Three CI drift checks (`check-mount-paths`, `check-vercel-json`, `check-module-routes`) re-run the pure codegen in memory and fail the build on any byte mismatch, missing file, orphan, or manifest-invariant violation (mountPath uniqueness, page/layout pattern uniqueness, orphan layouts, top-level segment ownership). Per-tenant enable/disable is enforced at runtime by the auto-emitted layout/page guard calling `resolveTenant(host)` then `tenant.enabledModules.includes(slug)` → `notFound()`. The big greenfield gaps for Farrago: codegen does NOT emit `route.ts` API handlers (Stripe webhooks, public buyer/checkout endpoints) — `handlers` is a documented-but-deferred capability and the `/api/cron/[jobSlug]` + `/api/modules/[slug]/webhooks/[hookSlug]` route handlers do not exist on disk; and there is zero support for inter-module dependencies/ordering.

## Doc/code drift
- architecture.mdx#7 (Module Lifecycle, line 824) instructs hand-adding re-export files under apps/web/app/s/[host]/(modules)/<mountPath>/ — but that tree is 100% codegen-owned and gitignored; hand-adding files triggers a 'refusing to delete non-generated file' throw on the next codegen run (module-routes-codegen.ts:224-232). tenant-routing.mdx and the in-tree README are correct.
- architecture.mdx#8 (line 863-873) shows resolveTenant as a single top-level unstable_cache with a functional `tags: (host)=>[...]`; actual resolve.ts:35-42 wraps unstable_cache per-call with a static key (['resolve-tenant', host]) and static tags (['host:'+host]).
- architecture.mdx#4 App Router layout (lines 396-401) lists api/modules/[moduleSlug]/webhooks/[hookSlug]/route.ts and api/cron/[jobSlug]/route.ts as part of the layout; neither file exists on disk (only api/orpc and api/debug-trace). vercel-json-codegen.ts:30-31 refers to the cron handler in future tense ('will consume').
- tenant-routing.mdx / mount-paths.ts header claim RESERVED_MOUNT_PATHS is consumed by reserved-path checks 'when wired up' — the page-slug↔mount-path collision check is explicitly unimplemented, so the generated array currently has no runtime consumer.

## Detailed findings
## 1. How a module is registered + what codegen turns manifests into

### Registration (the hand-authored edits)
The single source of truth for "which modules exist in this deploy" is `MODULE_REGISTRY` in `packages/modules/src/registry.ts:29-34` — a plain object keyed by slug, `satisfies Record<string, ModuleExport>`. Adding a module = import its default export and add one keyed line (`registry.ts:8-28` comment spells this out). Each module's `index.ts` calls `defineModule(...)` (`packages/module-kit/src/define.ts`, a runtime identity fn that only pins types) assembling `{ manifest, blocks, settingsSchema?, dashboard? }` (`module-kit/src/types.ts:195-213`). The `manifest.capabilities` shape is the authoritative `ModuleCapabilities` type in `packages/db/src/schema/core.ts:85-126` (re-exported through module-kit so the JSONB column and manifests share one shape, `types.ts:36-40`).

Two additional one-line edits for full-feature modules:
- oRPC router: `packages/modules/src/routers.ts:18-24` — explicit per-module import + key (kept explicit, not registry-walked, to preserve end-to-end procedure types because `ModuleExport.orpcRouter` is typed `unknown`, `types.ts:184-200`). Composed into the app router at `packages/router/src/index.ts:30-33` (`{ ...coreRouter, modules: moduleRouters }`).
- Drizzle tables: `packages/modules/src/schemas.ts:19-24` — strict rule that every export must be a `pgTable` instance (drizzle-kit walks every export). Consumed by `packages/db/src/schema/index.ts` via `export * from '@modules-fm/modules/schemas'`.

Note the deliberate import-boundary split: `index.ts` does NOT expose `orpcRouter` (would drag `postgres-js`/`next/cache`/`next/headers` into client bundles); the router is wired only in the server-only `routers.ts` (`shows/index.ts:25-33`).

### Codegen targets (what manifests become)
`pnpm modules:codegen` runs three pure builders (`packages/modules/scripts/codegen.ts:31-51`):

1. **`packages/modules/src/mount-paths.ts`** — `buildMountPathsFile()` (`scripts/mount-paths-codegen.ts:32-71`) collects every `routes.mountPath` plus the leading segment of every `topLevelPages[].pattern`, dedupes + alphabetises, emits `RESERVED_MOUNT_PATHS: readonly string[]`. Current output: `["/music","/share","/shows"]` (`src/mount-paths.ts:20-24`).

2. **`apps/web/vercel.json`** — `buildVercelJsonFile()` (`scripts/vercel-json-codegen.ts:33-54`) flatMaps every `capabilities.server.cron[]` into `{ path: '/api/cron/<slug>.<cronSlug>', schedule }`, sorted, emitted as `{ $schema, crons }`. Empty `crons` today (no module declares cron).

3. **Route-shim tree** under `apps/web/app/s/[host]/(modules)/<mountPath>/` and top-level pages under `apps/web/app/s/[host]/<segment>/` — `buildModuleRouteFiles()` / `writeModuleRouteFiles()` (`scripts/module-routes-codegen.ts:103-276`). For each module with a `routes` capability that has `pages`:
   - Always emits a module-root `layout.tsx` carrying the tenant guard (`renderRootLayout`, lines 280-312).
   - One `page.tsx` per `pages[]` entry as a thin `export { Page as default } from '@modules-fm/modules/<slug>/routes'` (`renderPage`, 321-326).
   - Nested `layout.tsx` re-exports for each non-root `layouts[]` entry (`renderNestedLayout`, 314-319).
   - Optional `loading.tsx` / `error.tsx` siblings when a segment declares `loading`/`error` (`renderSegmentExtras`, 401-437). `error.tsx` gets `'use client'` prepended and re-exports from `<slug>/routes/client` (NOT the main barrel — server import graph can't be bundled into a client boundary, 418-433).
   - `topLevelPages[]` materialise OUTSIDE `(modules)/` under `[host]/<pattern>/page.tsx` with an inlined per-page guard (`renderTopLevelPage`, 339-362).

`pnpm modules:sync` (`scripts/sync.ts:149-174`) runs the exact same three codegen functions, THEN upserts catalog rows (`syncCatalogRows`, 96-147): one `modules` row per registry entry with `capabilities` JSONB + `blockSchemas` (`{ [blockSlug]: zodToJsonSchema }`) + `settingsSchema` snapshot, conflict-keyed on `modules.slug`. sync also depends on `db:migrate` first (turbo.json:59-62).

The verified on-disk output for shows confirms the format (`apps/web/app/s/[host]/(modules)/shows/layout.tsx:1-21`, top-level `share/[shareId]/page.tsx:1-17`).

## 2. EXACT boundary: codegen-owned vs hand-authored in apps/web

**Codegen FULLY OWNS (safe to change, never hand-edit):**
- The entire `apps/web/app/s/[host]/(modules)/` subtree (every `layout.tsx`/`page.tsx`/`loading.tsx`/`error.tsx`). It is gitignored (`apps/web/app/s/[host]/(modules)/.gitignore:8-10` — `*` except `.gitignore` and `README.md`).
- Any top-level segment dir a module declares via `topLevelPages` (e.g. `[host]/share/`).
- `apps/web/vercel.json` (fully managed; hand edits caught by drift check — `vercel-json-codegen.ts:10-15`).
- `packages/modules/src/mount-paths.ts` (GENERATED FILE banner, `src/mount-paths.ts:1-2`).

**Safety mechanism:** every generated file begins with `GENERATED_HEADER` = `// AUTO-GENERATED by @modules-fm/modules sync — do not edit.` (`module-routes-codegen.ts:36-37`). On orphan cleanup, codegen REFUSES to delete any file under `(modules)/` whose first line isn't that header — it throws telling you to migrate the content into the module's `routes/` folder (`writeModuleRouteFiles`, lines 217-267). `TRACKED_BASENAMES` (`.gitignore`, `README.md`) are preserved unconditionally (line 84). Orphan cleanup walks ONLY `(modules)/` plus the per-segment top-level dirs the codegen owns this run — never the rest of `[host]/` (lines 53-64, 241-267), so hand-written `[host]/layout.tsx`, `[host]/not-found.tsx`, `[host]/[[...slug]]/page.tsx` are safe.

**Hand-authored in apps/web (the "don't touch" perimeter that a new module should NOT need to touch):**
- `apps/web/app/s/[host]/layout.tsx`, `not-found.tsx`, `[[...slug]]/page.tsx` (the builder catch-all), the `(platform)/` tree, `apps/web/middleware.ts`, `apps/web/app/api/orpc/[[...orpc]]/route.ts`.

**What a new ticketing/events/membership module WOULD cause to change, and whether it's safe:**
- `mount-paths.ts` → regenerated (codegen output, safe).
- `vercel.json` → regenerated IF the module declares `server.cron` (codegen output, safe).
- New shim tree under `(modules)/<mountPath>/` and any `topLevelPages` segment → generated (safe, gitignored).
- Hand edits needed in `packages/modules/src/` (NOT apps/web): `registry.ts` (+1 line), `routers.ts` (+1 line if oRPC), `schemas.ts` (+N lines if tables), and `package.json` exports map (the per-subpath exports like `./shows/routes`, `./shows/routes/client` — `packages/modules/package.json:13-24`). These are inside the modules package, not apps/web, so the "don't touch apps/web" invariant holds for ordinary module surfaces.

## 3. Check scripts — invariants enforced

All three are DB-free, never write to disk, re-run the same pure builders in memory, and exit non-zero on mismatch pointing at `pnpm modules:sync`/`codegen` as the fix.

- **`modules:check-mount-paths`** (`scripts/check-mount-paths.ts:27-47`): byte-for-byte compares regenerated `mount-paths.ts` body against the committed file.
- **`modules:check-vercel-json`** (`scripts/check-vercel-json.ts:27-47`): byte-for-byte compares regenerated `vercel.json` body against the committed file.
- **`modules:check-module-routes`** (`scripts/check-module-routes.ts`): two jobs.
  - Manifest invariants (`validateManifests`, 58-112): (a) `mountPath` must be unique across modules (lines 65-71); (b) page patterns unique within a module (86-93); (c) layout patterns unique within a module (75-84); (d) every non-root declared layout must have at least one page underneath it — else "orphan layout" error (98-110).
  - On-disk drift (`validateOnDisk`, 116-154): every desired generated file must exist and match exactly; flags `missing generated file`, `generated file out of date`, `orphan generated file` (header present, no manifest match), and `non-generated file under (modules)/` (no header → must be migrated).
  - Additional codegen-time invariant: `topLevelPages` leading segment must be owned by at most one module, else throw (`module-routes-codegen.ts:171-177`); catch-all top-level segments (`[[...slug]]`, `[...x]`) throw as unsupported (`extractDynamicSegments`, 372-389).

**Constraints a new module must satisfy:** unique `mountPath`; unique top-level leading segment; no duplicate page/layout patterns; every declared layout must cover a page; route component named exports must exist in `<slug>/routes` (enforced by TypeScript on the generated re-exports, not by the check — `check-module-routes.ts:19-23`); `error` slots require a `<slug>/routes/client` barrel.

## 4. Enabled/disabled modules at runtime

The auto-emitted root `layout.tsx` for each mountPath does: `const tenant = await resolveTenant(decodeURIComponent(host)); if (!tenant?.enabledModules.includes('<slug>')) notFound();` (`module-routes-codegen.ts:297-310`, verified on disk at `shows/layout.tsx:8-20`). Nested layouts/pages need no guard — the parent layout covers the subtree. `topLevelPages` inline the same guard per-page since they sit outside the mount layout (`renderTopLevelPage`, 339-362; verified `share/[shareId]/page.tsx:8-16`).

`resolveTenant` (`packages/tenant/src/resolve.ts:35-42`) wraps `loadTenantContextByHost` in a per-host `unstable_cache` tagged `host:<host>` (revalidate 300). `enabledModules` is computed in `packages/db/src/queries/tenants.ts:74-84` by joining `tenant_modules` rows (per-tenant) and mapping `moduleSlug`; suspended tenants (`status !== 'active'`) return null (line 79). So per-tenant enable = a `tenant_modules` row exists; disable = soft-delete that row → routes 404, blocks skip, dashboard hides (architecture.mdx#7-module-lifecycle, "Disabling"). Module catalog `status` (active/deprecated/hidden) gates NEW enables at the oRPC layer, NOT runtime routing.

## Doc ↔ code drift found
1. **architecture.mdx#7 step 2** ("If the module has routes, add thin re-export files under apps/web/app/s/[host]/(modules)/...") is STALE/misleading — that tree is 100% codegen-owned and gitignored; you must NOT hand-add files there (the codegen would throw on the next run, `module-routes-codegen.ts:224-232`). tenant-routing.mdx and the in-tree README.md are correct; architecture.mdx#7 was not updated.
2. **architecture.mdx#8** shows `resolveTenant = unstable_cache(async (host)=>..., ['resolve-tenant'], { tags: (host)=>[...] })` with a function-valued `tags`. Actual code (`resolve.ts:35-42`) wraps `unstable_cache` PER CALL with static `['resolve-tenant', host]` key parts and static `tags: ['host:'+host]` — because Next's `unstable_cache` takes a static tags array. Functional-tags form shown in docs is not real.
3. **architecture.mdx#4 App Router layout** lists `api/modules/[moduleSlug]/webhooks/[hookSlug]/route.ts` and `api/cron/[jobSlug]/route.ts` as existing handlers — neither exists on disk (only `api/orpc/[[...orpc]]/route.ts` and `api/debug-trace/route.ts` are present). vercel-json-codegen.ts:30-31 also refers to the cron handler as one the script "will consume" (future tense) — confirming it's not built.
4. **mount-paths.ts header** claims consumption by `@modules-fm/tenant/host` reserved-path checks "(when wired up)" — the page-slug↔mount-path collision check is explicitly NOT implemented (tenant-routing.mdx#page-slug-mount-path-collision-check; an artist can still create a page slug `shows` that gets silently shadowed).

## Reuse for Farrago
The three Farrago modules follow the existing "add a module" workflow with ZERO apps/web edits for ordinary surfaces. For each of events (evolve shows), ticketing, memberships: (1) create `packages/modules/src/<slug>/` with `manifest.ts` (declare `capabilities.routes.mountPath` e.g. `/events`, `/tickets`; `pages[]` with `loading`/`error`; `blocks[]`; `server.orpc:true`; `schema.prefix:'m_<slug>_'`; `settings:true`), `index.ts` calling `defineModule`, a `routes/index.ts` barrel (+ `routes/client.ts` if any `error` slot), `server/orpc.ts`, `schema.ts`, blocks, and optional `dashboard/{Manager,Settings}.tsx`. (2) Add one keyed line to `registry.ts`, one line to `routers.ts` (oRPC), N lines to `schemas.ts` (tables), and the per-subpath entries to `packages/modules/package.json` exports. (3) Run `pnpm modules:sync` — it migrates tables, upserts the catalog row with JSON-Schema snapshots, and regenerates mount-paths.ts + vercel.json + the route shim tree (gitignored, under (modules)/<mountPath>/). (4) CI's three check scripts verify no drift; satisfy invariants (unique mountPath, unique patterns, layouts cover pages, single-owner top-level segments). At runtime each module's public routes auto-gate on `tenant.enabledModules.includes('<slug>')`, and Farrago enables them per-tenant via the existing `tenantModules.enable` flow. Reuse `topLevelPages` for short branded buyer/scan URLs (e.g. `/t/<ticketId>`, `/scan`) exactly like stream's `/share/<id>`. The Zod→JSON-Schema block snapshotting, per-tenant `settings` JSONB, dashboard Manager/Settings slots, and the oRPC composition into `/api/orpc/*` are all directly reusable for the events/ticketing/membership admin + read surfaces.

## Gaps for Farrago
- No route.ts API-handler codegen. The `handlers` route capability is documented as DEFERRED (tenant-routing.mdx 'Route handlers' section) and there is NO code emitting `<dir>/route.ts`. Ticketing's Stripe webhook, checkout/session-create endpoints, public buyer/anonymous endpoints, and PDF/QR-image endpoints (non-HTML responses) all need route handlers. Either the codegen must be extended to support a `routes.handlers[]` field (emit `route.ts` re-exporting GET/POST), or apps/web must be hand-edited (violating the no-touch rule) to add e.g. `app/api/modules/[slug]/webhooks/...`.
- Webhook capability is declared in the type (`ModuleCapabilities.server.webhooks?: string[]`, core.ts:121) and surfaced in a dashboard capability badge, but NOTHING consumes it — no codegen, no generated `/api/modules/[slug]/webhooks/[hookSlug]/route.ts` (the docs claim this file exists; it does not). Stripe Connect/account webhooks for Farrago have no wiring path today.
- Cron capability is declared and vercel-json-codegen writes the `crons` array into vercel.json, but the `/api/cron/[jobSlug]/route.ts` handler it points to does NOT exist (vercel-json-codegen.ts:30-31 says it 'will consume'). Any Farrago background job (e.g. expire reservations, retry failed emails, re-verify) needs that handler built first.
- NO inter-module dependency / ordering support anywhere — no `requires`/`dependsOn`/`peerModules` field in the manifest, registry, or defineModule (define.ts). ticketing→events and membership→ticketing+events cannot be expressed; nothing enforces that enabling ticketing requires events also enabled, nor any deterministic ordering at sync/enable time. This is the known greenfield need and must be designed (e.g. add a manifest `requiresModules: string[]`, validate in check-module-routes, and gate tenantModules.enable).
- Top-level catch-all segments are unsupported (extractDynamicSegments throws on `[...x]`/`[[...x]]`), so any Farrago buyer flow needing a catch-all public URL outside a mountPath must use the builder catch-all or extend codegen.
- No payments/email/QR/PDF/checkout infrastructure exists anywhere in the repo — these are entirely greenfield; the registry/codegen only wires routes, blocks, oRPC, settings, tables. None of the cross-cutting services ticketing/membership need are scaffolded.
- Page-slug ↔ mount-path collision is NOT enforced (RESERVED_MOUNT_PATHS is generated but unused by the page-create procedure), so a tenant could create a page slug colliding with `/events` or `/tickets` and silently shadow the module — Farrago would want this check wired before launch.
- Module catalog `status` gates new enables but cannot express 'this module is only available if module X is enabled' — membership's free-QR-per-event feature implicitly assumes events+ticketing are present, with no platform-level guarantee.

## Open questions
- Should inter-module dependencies be modeled as a new manifest field (e.g. requiresModules: string[]) validated by check-module-routes + enforced at tenantModules.enable, or resolved purely at sync/registry ordering time? The codegen currently iterates MODULE_REGISTRY in object-insertion order with no topological sort.
- For Stripe webhooks, is the intended path to extend the route codegen with a `routes.handlers[]` capability (preferred — keeps apps/web untouched) or to add a hand-authored api/modules/[slug]/webhooks/[hookSlug]/route.ts dispatcher to apps/web (the doc'd-but-nonexistent design)?
- Public/anonymous buyer routes: do they go under a module mountPath (auto-guarded by enabledModules) or as topLevelPages? Either way the guard calls notFound() for disabled modules — is that acceptable UX for a checkout/scan URL, or is a custom not-found needed (also a deferred capability)?
- Does the QR/PDF/ticket-image endpoint need to be a route.ts (binary/non-HTML response), which is unsupported by codegen today, or can it be served via an oRPC procedure / the existing /api/orpc surface?

## Citations
- `packages/modules/src/registry.ts:29-34` — MODULE_REGISTRY is the single source of truth; adding a module is one keyed import line
- `packages/modules/src/routers.ts:18-24` — oRPC routers wired via explicit per-module import in routers.ts to preserve types (orpcRouter typed unknown)
- `packages/modules/src/schemas.ts:11-24` — Schema barrel requires every export be a pgTable; one line per module with tables
- `packages/modules/scripts/codegen.ts:31-51` — modules:codegen runs three pure builders: mount-paths, vercel.json, route shim tree
- `packages/modules/scripts/sync.ts:96-174` — modules:sync runs the same codegen plus catalog upsert with zodToJsonSchema snapshots, after db:migrate
- `packages/modules/scripts/mount-paths-codegen.ts:32-71` — buildMountPathsFile collects mountPath + topLevelPages leading segments into RESERVED_MOUNT_PATHS
- `packages/modules/src/mount-paths.ts:20-24` — Generated mount-paths output is /music,/share,/shows
- `packages/modules/scripts/vercel-json-codegen.ts:30-54` — vercel.json codegen maps server.cron entries to /api/cron/<slug>.<cronSlug>; references a handler that will consume them (not built)
- `packages/modules/scripts/module-routes-codegen.ts:103-192` — Route codegen emits root layout guard, page re-exports, nested layouts, loading/error siblings, topLevelPages
- `packages/modules/scripts/module-routes-codegen.ts:36-37, 217-267` — Generated files carry GENERATED_HEADER; codegen refuses to delete non-generated files under (modules)/
- `apps/web/app/s/[host]/(modules)/.gitignore:8-10` — (modules)/ tree is gitignored except .gitignore and README
- `packages/modules/scripts/module-routes-codegen.ts:297-310` — Auto-emitted root layout gates on resolveTenant + enabledModules.includes(slug) then notFound
- `apps/web/app/s/[host]/(modules)/shows/layout.tsx:8-20` — Verified generated shows layout on disk uses the enabledModules guard
- `apps/web/app/s/[host]/share/[shareId]/page.tsx:8-16` — topLevelPages inline per-page guard outside (modules)/
- `packages/modules/scripts/check-mount-paths.ts:27-47` — check-mount-paths byte-compares regenerated body vs committed file
- `packages/modules/scripts/check-vercel-json.ts:27-47` — check-vercel-json byte-compares regenerated body vs committed file
- `packages/modules/scripts/check-module-routes.ts:58-154` — check-module-routes enforces mountPath uniqueness, pattern uniqueness, orphan-layout, and on-disk drift
- `packages/modules/scripts/module-routes-codegen.ts:171-177, 372-389` — topLevelPages leading-segment single-owner enforced; catch-all top-level segments throw
- `packages/db/src/schema/core.ts:85-126` — ModuleCapabilities type declares routes/layouts/pages/topLevelPages and server.orpc/webhooks/cron, schema.prefix, settings
- `packages/module-kit/src/types.ts:195-213` — ModuleExport shape (manifest, blocks, orpcRouter unknown, settingsSchema, dashboard) defined in module-kit
- `packages/module-kit/src/define.ts` — defineModule/defineBlock are runtime identity helpers; no inter-module dependency field exists
- `packages/db/src/queries/tenants.ts:74-84` — enabledModules computed from tenant_modules join; suspended tenants return null
- `packages/tenant/src/resolve.ts:35-42` — resolveTenant wraps unstable_cache per-call with static host-tagged key (docs show functional tags — drift)
- `turbo.json:34-51` — Turbo wires @modules-fm/modules#modules:codegen as a dependency of web dev/build/typecheck/lint only
- `apps/docs/content/docs/tenant-routing.mdx#deferred-capabilities (Route handlers section, ~lines 413-431)` — Route handlers (route.ts) are an explicitly DEFERRED capability — codegen does not emit them
- `apps/docs/content/docs/architecture.mdx#7-module-lifecycle (line 824)` — Docs lifecycle step 2 says hand-add re-export files under apps/web — stale vs codegen-owned gitignored tree
- `apps/docs/content/docs/architecture.mdx#4-routing-middleware (lines 396-401)` — Docs App Router layout lists api/modules/.../webhooks and api/cron handlers that do not exist on disk
- `apps/docs/content/docs/tenant-routing.mdx#page-slug-mount-path-collision-check (~lines 457-469)` — Page-slug to mount-path collision check is unimplemented (artist can shadow a module route)
- `apps/web/app/api/orpc/[[...orpc]]/route.ts (and absence of cron/webhook dirs)` — Only api/orpc and api/debug-trace route handlers exist in apps/web; no cron/webhook handlers
