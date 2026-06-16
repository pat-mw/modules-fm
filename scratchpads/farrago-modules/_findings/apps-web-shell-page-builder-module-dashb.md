# apps/web shell + page builder + module dashboard/settings surfaces

## Summary
apps/web is split into three concerns: the platform shell under `app/(platform)/` (marketing root, `(auth)` login/signup, `/dashboard/*` artist dashboard, `/admin/*`), the tenant microsite renderer under `app/s/[host]/` (catch-all page renderer + a codegen-generated `(modules)/` route group), and module-contributed surfaces that are mounted generically. The critical "don't touch apps/web" mechanism is real: a module's dashboard Manager+Settings render through one hand-authored generic page (`/dashboard/modules/[moduleSlug]/page.tsx`) that reads `mod.dashboard?.Manager` / `Settings` off the registry, and a module's public routes are materialised by `pnpm modules:sync` route codegen into thin re-export shims under `app/s/[host]/(modules)/<mountPath>/` (and optionally tenant-root `topLevelPages/`). Page-builder blocks appear automatically because the palette is built from `MODULE_REGISTRY` ∩ enabled modules. The builder is local-first via a TanStack DB localStorage collection (`page-builder-draft.ts`) with an explicit Save→`pages.commit` oRPC flush. So adding a normal block-only or route+dashboard module requires zero apps/web edits — the only hand-authored coupling points are the static `NAV_ITEMS` sidebar list and the registry/routers barrels in `packages/modules`. Gaps for Farrago center on inter-module deps (unsupported), payments/email/webhooks/jobs (greenfield), and anonymous public POST flows (checkout) which have no precedent in the read-only tenant renderer.

## Detailed findings
## 1. apps/web layout (shell vs tenant renderer vs module surfaces)

**Platform shell (hand-authored):** `app/(platform)/` — root marketing page, `(auth)/{login,signup,welcome,reset-password}`, `/admin/{,modules,tenants}`, and the dashboard. Dashboard chrome is in `dashboard/layout.tsx` (auth gate + `DashboardOrpcProvider`) and `dashboard/(shell)/layout.tsx` (sidebar/dock chrome, single-tenant resolve). Nav is a static list in `dashboard/_components/nav-items.ts:33` — Pages, Modules, Domains, Theme, Settings.

**Tenant microsite renderer (hand-authored):** `app/s/[host]/layout.tsx` + `[[...slug]]/page.tsx` resolve tenant by host, load page+blocks, render via shared `lib/block-rendering/block-list-renderer` with `filterEnabledModules` and server-side `SERVER_BLOCK_LOADERS` data prefetch (`[[...slug]]/page.tsx:45`). Public pages 404 if `status !== 'published'`.

**Module-contributed surfaces (codegen / registry-driven):**
- Public routes: `app/s/[host]/(modules)/shows/*` are generated shims carrying `// AUTO-GENERATED` headers, re-exporting from `@modules-fm/modules/shows/routes`. Generator: `packages/modules/scripts/module-routes-codegen.ts`. The `(modules)/` tree is fully codegen-owned (it refuses to delete non-generated files; `TRACKED_BASENAMES` = `.gitignore`,`README.md`). `topLevelPages` materialise at tenant root (e.g. `share/[shareId]`) with an inline `resolveTenant + enabledModules.includes(slug)` gate.
- Dashboard Manager/Settings: generic `dashboard/(shell)/modules/[moduleSlug]/page.tsx:49` reads `mod.dashboard?.Manager` and `mod.dashboard?.Settings` and mounts them; Settings gets `initialSettings={enabledRow.settings}`. Contract is `ModuleDashboardSlots` in `module-kit/src/types.ts:179`.

## 2. Page builder
- `/dashboard/pages` list + `/dashboard/pages/[pageId]` builder (palette/canvas/inspector) + `/preview`. Builder server loader builds `palette` from `Object.entries(MODULE_REGISTRY)` ∩ enabled set (`[pageId]/page.tsx:70`); disabled modules show greyed blocks with inline Enable. Components/schemas don't cross RSC — client re-resolves from registry.
- Local-first: `apps/web/collections/page-builder-draft.ts` localStorage collection (row = `{draft,synced,isDirty}`), explicit Save flushes via `commitPageDraft`→`pages.commit` single tx. SSR-safe via `useState + subscribeChanges` (not `useLiveQuery`). Matches `tanstack-db-collections.mdx` §3-7.

## 3. Module dashboard contract (no apps/web edit)
A new module gets a dashboard surface automatically: `/dashboard/modules` lists every registry module; `/dashboard/modules/[slug]` mounts its Manager+Settings. Manager CRUD works because `DashboardOrpcProvider` (`dashboard/_components/orpc-provider.tsx`) mounts `ModuleOrpcProvider` with an `x-tenant-id`-scoped client; modules call `useModuleOrpc()` (shows Manager `dashboard/Manager.tsx:28`). The ONLY thing not auto-surfaced is a dedicated top-level sidebar entry (would need a `NAV_ITEMS` append) — but the per-module page exists regardless.

## 4. Theme/tenant settings
`/dashboard/theme` = TanStack DB theme draft + inline live preview (`tenants.updateTheme`). `/dashboard/settings` = tenant prefs (navMode, dashboardChromeTheme). Per-module settings are separate, edited inside each module's Settings slot, persisted to `tenant_modules.settings` JSONB.

## Doc/code drift
- architecture.mdx:613 says module schema is "re-exported from `packages/db/src/schema/index.ts`" — FALSE. The barrel deliberately exports core only (cycle avoidance); drizzle picks up module tables via multi-path `schema: ['./src/schema/index.ts','../modules/src/schemas.ts']` in `drizzle.config.ts:40`.
- page-builder.mdx:66-69 says "MVP registry has no route-carrying modules" — stale: `shows` and `stream` ship routes today.

## Reuse for Farrago
Farrago's three modules slot into existing contracts with zero apps/web edits for the common cases. Dashboard surfaces (events Manager, ticket-type/orders management, scanner control, membership admin) all live as each module's `dashboard.Manager` / `dashboard.Settings` slots, rendered by the generic `/dashboard/modules/[moduleSlug]/page.tsx` — exactly how `shows` and `stream` Managers work today (CRUD via `useModuleOrpc()` against the tenant-scoped client). Public event pages, a checkout page, a member portal, and a door-scanner page are module-contributed public routes generated by the route codegen: declare `capabilities.routes.{mountPath,pages,layouts}` (e.g. events `/events`, `/events/[slug]`) or `topLevelPages` for tenant-root paths (e.g. `/tickets/[id]`, `/scan`, `/checkout` — `topLevelPages` is the precedent set by stream's `/share/[shareId]`). Page-builder blocks (e.g. an events list/featured-event block, a "buy tickets" block, a membership-join block) appear automatically once the module is in `MODULE_REGISTRY` and enabled — same `useData` + `Render`/`Editor` + `SERVER_BLOCK_LOADERS` pattern shows already uses for live data. Module tables (`m_events_*`, `m_ticketing_*`, `m_membership_*`) follow the `m_<slug>_` prefix convention and are picked up by drizzle.config's multi-path schema. Per-module settings (Stripe account ref, ticketing fees, membership tiers) live in `tenant_modules.settings` JSONB via the Settings slot. The local-first TanStack DB pattern can back any long-lived draft surface (e.g. a multi-step event editor).

## Gaps for Farrago
- Inter-module dependency is unmodeled: manifest Capabilities has no dependsOn/requires field; ticketing→events and membership→ticketing+events can only couple at runtime via oRPC calls (cross-module oRPC is allowed) but there's no enable-order enforcement, no 'enabling X auto-enables Y', and no compile-time guard. Needs a new capability + enable-cascade in tenantModules.enable.
- Anonymous/public POST flows have NO precedent: every tenant-site route is a read-only RSC that 404s for unpublished pages; checkout needs an anonymous buyer to submit a form / hit a mutation. oRPC procedures are tenantProcedure/protected; there is no public-write oRPC tier or public form-action path on the tenant site. Needs a new 'public/standard' procedure tier + a way for a module route to accept POST (route handler vs server action) without touching apps/web.
- No payments infra: Stripe Connect/checkout sessions, webhooks (no /api/webhooks/stripe route exists — only /api/orpc and /api/debug-trace), and connected-account onboarding are entirely greenfield. Modules can't currently register an API route handler via codegen (codegen emits page.tsx/layout.tsx/loading/error only — no route.ts).
- No email infra: ticket emails / membership receipts need a provider (React Email, Resend) — nothing in repo. No module hook to send transactional email.
- No QR / PDF generation: ticket QR codes, scanner verification, and guestlist PDF export are greenfield; no server-side rendering/asset pipeline beyond block rendering.
- No background jobs / cron: membership recurring-subscription reconciliation, ticket-expiry, post-event cleanup have no scheduler; module-kit has no job/cron registration capability.
- Member auth/login is platform-coupled: dashboard auth is for artists (tenant owners) via Supabase; a membership module needs end-customer login + a 'My Tickets' member portal scoped per tenant — there's no buyer/member identity model, only user_profiles for platform users. Needs a separate member identity surface that the shell doesn't host today.
- Sidebar nav is static (NAV_ITEMS) — modules don't contribute top-level nav entries; a Farrago 'Orders' or 'Scanner' top-level link would require an apps/web edit, though the per-module /dashboard/modules/<slug> page needs none.
- Reserved-slug / mountPath collision handling exists for module routes, but checkout/scan/tickets top-level segments must each be owned by exactly one module (codegen throws on conflict) — Farrago must partition these segments carefully across its 3 modules.

## Citations
- `apps/web/app/(platform)/dashboard/(shell)/modules/[moduleSlug]/page.tsx:49` — Generic module dashboard page mounts Manager+Settings off the registry — the no-edit-apps/web mount point for module dashboard surfaces
- `packages/module-kit/src/types.ts:179` — ModuleDashboardSlots contract: Manager (prop-less) + Settings(initialSettings); mounted at /dashboard/modules/<slug>
- `packages/modules/scripts/module-routes-codegen.ts:103` — Public module routes are codegen shims that re-export from the module's routes barrel; (modules) tree fully owned by codegen, refuses to delete non-generated files
- `packages/db/src/schema/core.ts:95` — Route capability shape: mountPath, layouts, pages, topLevelPages (tenant-root routes outside mountPath)
- `packages/modules/src/shows/manifest.ts:42` — shows manifest declares routes (mountPath /shows + pages) and topLevel precedent (stream /share, /music)
- `apps/web/app/s/[host]/[[...slug]]/page.tsx:24` — Tenant microsite catch-all renderer resolves host, loads published page, renders blocks with server loaders
- `apps/web/app/(platform)/dashboard/pages/[pageId]/page.tsx:70` — Builder palette built from MODULE_REGISTRY intersect enabled modules — module blocks appear automatically
- `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/palette.tsx:163` — Palette UI groups blocks by module, inline Enable on disabled modules
- `apps/docs/content/docs/page-builder.mdx#5-local-first-drafts` — Local-first builder: TanStack DB localStorage draft, explicit Save -> pages.commit single tx
- `apps/web/app/(platform)/dashboard/_components/nav-items.ts:33` — Static NAV_ITEMS list — Modules link is generic /dashboard/modules; adding a sidebar entry is a hand edit
- `apps/web/app/(platform)/dashboard/_components/orpc-provider.tsx:43` — DashboardOrpcProvider mounts ModuleOrpcProvider with x-tenant-id-scoped client so module Manager/Settings/Editors can call oRPC
- `packages/modules/src/routers.ts:21` — Module oRPC routers merged by explicit per-module import in routers.ts (registry.orpcRouter is typed unknown)
- `packages/modules/src/registry.ts:29` — Adding a module to the registry is one import+key edit; consumers (sync, block-renderer, routers, schemas) key off it
- `packages/db/src/schema/index.ts:20` — DRIFT: db schema barrel exports core only, NOT module schemas; migrations pick module tables via drizzle.config multi-path
- `packages/db/drizzle.config.ts:40` — DRIFT confirm: drizzle.config schema multi-path includes ../modules/src/schemas.ts
- `apps/docs/content/docs/architecture.mdx:615` — Cross-module interaction must go through oRPC; modules never query other modules' tables directly
- `apps/web/app/(platform)/dashboard/(shell)/theme/page.tsx:38` — Theme editor uses TanStack DB draft + inline preview, commitTheme -> tenants.updateTheme
