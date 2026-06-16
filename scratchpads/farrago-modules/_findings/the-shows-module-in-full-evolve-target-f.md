# The `shows` module in full (EVOLVE-TARGET for the future `events` module) — packages/modules/src/shows/*, plus its platform wiring (module-kit procedures/define, registry, routers, codegen) and the canonical docs in apps/docs/content/docs/modules.mdx + architecture.mdx.

## Summary
`shows` is the platform's reference "full-feature" module: it ships one Drizzle table (`m_shows_shows`), an oRPC router (artist CRUD + reorder + per-tenant updateSettings + a `public.*` sub-router), two page-builder blocks (`upcoming-shows` list, `featured-show` pointer), two public routes (`/shows`, `/shows/[showSlug]`) materialized by route codegen, and a dashboard Manager (CRUD + drag-reorder) + Settings (timezone, showPastShows, defaultDescription). It exercises every module seam EXCEPT webhooks/cron/payments/email — those are explicitly deferred to a future `tickets` module per architecture.mdx. Reads run on two tiers: SSR/public renders use direct-Drizzle helpers in `server/queries.ts` wrapped in `unstable_cache` with `tenant:{id}:shows[:{showId}]` tags; dashboard/canvas reads go through `moduleProcedure('shows')` oRPC; the `public.*` tier exists as a stable external API but is NOT used by SSR. Tenant scoping is purely application-level (`eq(shows.tenantId, …)` in every query) — there is NO row-level security on `m_shows_shows` or any core table despite the docs claiming RLS as a "second line of defence" (real drift). Adding a module requires only registry edits and codegen; `apps/web` is never hand-edited. Critically, there is NO module-to-module dependency mechanism anywhere in the platform, and payments/email/QR/PDF/checkout are 100% greenfield.

## Detailed findings
## 1. Drizzle schema — the shape of a "show"

`packages/modules/src/shows/schema.ts:42-67` defines `export const shows = pgTable('m_shows_shows', {...})`.

Columns (schema.ts:45-62):
- `id` uuid PK defaultRandom (`:45`)
- `tenantId` uuid NOT NULL → `tenants.id` ON DELETE CASCADE (`:46-48`) — first column after id, per platform convention (architecture.mdx#module-owned-tables-convention, line 611)
- `slug` text NOT NULL (`:49`)
- `title` text NOT NULL (`:50`)
- `startsAt` timestamptz NOT NULL (`:51`)
- `endsAt` timestamptz nullable (`:52`)
- `venue` text NOT NULL (`:53`)
- `city` text NOT NULL (`:54`)
- `country` text nullable (`:55`)
- `description` text nullable — markdown (`:56`)
- `ticketUrl` text nullable (`:57`) — the ONLY ticketing concept today: a plain external link
- `coverAssetId` uuid nullable, references `assets.id` by value but **NOT declared as an FK** — cascade is best-effort in the `remove` handler; orphan assets accepted as v1 limit (`:58`, header comment :24-27)
- `position` int NOT NULL default 0 — drag-reorder override (`:59`)
- `createdAt` / `updatedAt` timestamptz defaultNow NOT NULL (`:60-61`)

Indexes (schema.ts:63-66):
- `m_shows_shows_tenant_slug_idx` UNIQUE on `(tenantId, slug)` — enforces per-tenant slug uniqueness for `/shows/[showSlug]` routing (`:64`)
- `m_shows_shows_tenant_order_idx` on `(tenantId, position, startsAt)` — covers the canonical sort: manual position first, then chronological (`:65`)

Types exported: `Show = $inferSelect`, `NewShow = $inferInsert` (`:69-70`).

**RLS: NONE.** No `enableRLS`/`pgPolicy`/`createPolicy` anywhere in packages/db/src or in migrations for app tables — verified by grep. The only RLS in the repo is on Supabase Storage buckets (`packages/db/drizzle/0002_tenant_assets_bucket.sql`, `0006_tenant_audio_bucket.sql`). Tenant isolation for `m_shows_shows` is enforced ONLY by `eq(shows.tenantId, …)` in application code.

The table is re-exported through `packages/modules/src/schemas.ts:19` (`export { shows } from './shows/schema'`), which `packages/db/src/schema/index.ts` re-exports so drizzle-kit's migration generator sees it. Strict rule: schemas.ts may only re-export `pgTable` instances, never types (schemas.ts:11-17).

## 2. oRPC server — queries, loaders, mutations, two-tier reads

Three server files:

**`server/queries.ts`** — direct-Drizzle helpers, `tenantId` always first arg, no implicit context. Used by SSR routes + block loaders inside `unstable_cache` (no oRPC round-trip):
- `loadUpcomingShows(tenantId, limit?)` — `startsAt >= now`, order `position asc, startsAt asc` (`:29-39`)
- `loadAllShows` (`:46-56`), `loadPastShows` (past only, desc, unused by v1 `:62-73`)
- `loadShowBySlug(tenantId, slug)` (`:79-89`), `loadShowById(tenantId, id)` (`:95-105`) — both return null for missing/cross-tenant

**`server/orpc.ts`** — the router. Exported as a plain object `showsRouter` (orpc.ts:80), NOT wrapped in `router({...})` (docs at modules.mdx:592 still show `router({...})` — DRIFT).
- Mutations gated by `moduleProcedure('shows')` (module-enabled check). All tenant-scoped via `eq(shows.tenantId, context.tenant.id)`.
- `create` (`:89-120`) — computes `position = max(position)+1` so new shows append; busts tags
- `update` (`:127-147`) — filters undefined keys so partial updates don't blank columns; sets `updatedAt`; throws `notFound` if 0 rows (cross-tenant safe); busts per-show tag
- `remove` (`:154-164`) — soft-fail (returns `{ok:true}` even if gone); cover-asset cleanup is best-effort
- `list` (`:171-188`) — `includePast` flag; default delegates to `loadUpcomingShows`
- `listUpcomingWithCovers` (`:203-224`) — resolves each row's `coverStorageKey` via `loadAsset`; feeds the upcoming-shows block's client `useData`
- `get` (`:227-231`), `getWithCover` (`:241-252`) — single show ± cover storageKey
- `reorder` (`:264-281`) — takes desired id order, rewrites `position = i+1` for each in a transaction; cross-tenant ids silently filtered by WHERE
- `updateSettings` (`:291-308`) — **local** Zod-validated write to `tenant_modules.settings` because core `tenantModules.updateSettings` is stubbed (the orpc pkg can't import module settings schemas without a dep cycle). Each settings-bearing module ships its own update path.
- `public.listUpcoming` / `public.getBySlug` (`:312-338`) via `publicTenantProcedure` — stable external API, NOT used by SSR (queries.ts is)

Cache-tag strategy (`bustShowsTags` :74-78): every mutation busts `tenant:{id}` + `tenant:{id}:shows`; update/remove also bust `tenant:{id}:shows:{showId}`.

**`server/loaders.ts`** — server-only block-data loaders, registered in `SERVER_BLOCK_LOADERS` (`packages/modules/src/server-loaders.ts:33`). Kept separate from the client-importable registry so DB/`next/cache` imports never reach the browser bundle (loaders.ts:1-22). `loadUpcomingShowsBlockData` and `loadFeaturedShowBlockData` wrap queries in `unstable_cache` (tags `tenant:{id}:shows[:{showId}]`, `revalidate: 300`) and pre-resolve cover `storageKey` so the pure `Render` never imports `loadAsset` (`:69-124`).

**The procedure ladder** (`packages/module-kit/src/procedures.ts` re-exports from `packages/orpc/src/procedures.ts`): `publicProcedure → authedProcedure → tenantProcedure → moduleProcedure(slug)`; sibling `publicTenantProcedure`. `tenantProcedure` requires `x-tenant-id` header + membership row (procedures.ts:108-149); `moduleProcedure(slug)` adds a `tenant_modules` enabled check, attaching `moduleSettings` (procedures.ts:190-217); `publicTenantProcedure` resolves tenant from `Host` header (procedures.ts:227-259). The tier-choice rule (modules.mdx#choosing-a-procedure-tier): block `useData`/Editors run inside `<DashboardOrpcProvider>` whose Host is the platform host, so they MUST call `moduleProcedure`; `public.*` only "comes alive" on the live tenant site.

## 3. Dashboard Manager / Settings

**Manager.tsx** (`dashboard/Manager.tsx`) — `'use client'`. Gets the oRPC client via `useModuleOrpc()` cast to a narrowed `ShowsClient` router shape (`:159`, `:60-70`). Pattern:
- TanStack Query `list({includePast:true})` (`:162-169`)
- "New show" + "Edit" share one `ShowFormDialog` (`:479-679`): title (auto-slugifies into slug until user edits, `:551-558` + `slugify` :80-89), slug (regex-validated), datetime-local start/end (`toDatetimeLocal` :97-103), venue, city, country, ticketUrl, AssetPicker for cover (`:646-652`), markdown textarea description
- Delete via AlertDialog confirm → `remove` mutation (`:378-407`)
- Drag-reorder via `@dnd-kit` with optimistic local order, reverts on error (`:222-231`, `reorderMut` :193-206)
- Mutations invalidate `['shows','list']` query; `toast` feedback throughout

**Settings.tsx** (`dashboard/Settings.tsx`) — `'use client'`. Receives `initialSettings` prop (the raw `tenant_modules.settings` JSONB), parses through `settingsSchema.safeParse` with `defaultSettings` fallback (`:62-65`). Controls: timezone NativeSelect (curated list :39-47), showPastShows Switch, defaultDescription Textarea. Save → `modules.shows.updateSettings`.

Both are mounted by the platform's generic module-detail page `apps/web/app/(platform)/dashboard/(shell)/modules/[moduleSlug]/page.tsx:49-50,121-141`: it reads `mod.dashboard?.Manager/Settings` off the registry and renders `<Manager />` / `<Settings initialSettings={enabledRow?.settings} />`. The page also drives enable/disable via server actions. `<ModuleOrpcProvider>` is mounted once at `apps/web/app/(platform)/dashboard/layout.tsx` so both Editors and Managers share one client (module-kit/src/orpc-context.tsx header).

**settings.ts** — `settingsSchema` (z.object: timezone default 'UTC', showPastShows default false, defaultDescription optional max 2000) (`:18-35`). Asymmetric `.default()`/`.optional()` is allowed because `settingsSchema` is `ZodType<TSettings, _, unknown>` validated server-side at write (module-kit/src/types.ts:201-210). `defaultSettings` hand-shaped (`:45-48`).

## 4. Routes

**manifest.ts:42-62** declares `routes.mountPath: '/shows'` with two pages: `{pattern:'', page:'ShowsIndex', loading:'ShowsListSkeleton'}` and `{pattern:'[showSlug]', page:'ShowPage', loading:'ShowDetailSkeleton', error:'ShowDetailError'}`.

The actual components live in `routes/` and are re-exported from `routes/index.ts` (server barrel) and `routes/client.ts` (client-only barrel for `ShowDetailError`, since error.tsx shims are `'use client'` and must not pull server route components). 

**ShowsIndex.tsx** — `resolveTenant(host)` → reads `tenant.moduleSettings.shows` for timezone + showPastShows → `unstable_cache(loadAllShows | loadUpcomingShows, [...], {tags:[tenant:{id}:shows], revalidate:300})` → renders list with `<Link href={/shows/${slug}}>`.

**ShowPage.tsx** — resolves tenant, `unstable_cache(loadShowBySlug)`, `notFound()` if missing, renders `<AssetImage>` cover, timezone-formatted date, `<Markdown>` description, ticketUrl CTA ("Get tickets").

**Skeletons/Error**: `ShowsListSkeleton.tsx` / `ShowDetailSkeleton.tsx` are server-renderable pulsing placeholders matching the real layout; `ShowDetailError.tsx` is `'use client'`, takes `{error, reset}`, renders retry + "back to shows".

**Route codegen** (`packages/modules/scripts/module-routes-codegen.ts`): walks `MODULE_REGISTRY`, and for each module with `routes.pages` emits, under `apps/web/app/s/[host]/(modules)/<mountPath>/`: a root `layout.tsx` carrying the `resolveTenant + tenant.enabledModules.includes(slug)` guard (`:280-312`), a `page.tsx` per page re-exporting from `@modules-fm/modules/<slug>/routes` (`:321-326`), `loading.tsx` from `/routes` and `error.tsx` (with `'use client'`) from `/routes/client` (`:401-437`). The tree is gitignored and fully codegen-owned; it refuses to delete non-generated files (`:224-232`). Also supports `topLevelPages` (root-mounted, e.g. stream's `/share`) and reserved-segment collision checks. `mount-paths-codegen.ts` regenerates `RESERVED_MOUNT_PATHS` (mount-paths.ts:20-24 currently `/music`,`/share`,`/shows`). The catalog row + JSON-Schema snapshots of every block schema + settings schema are upserted by `scripts/sync.ts` (keyed on `modules.slug`, `onConflictDoUpdate`, using `zodToJsonSchema`).

## 5. Blocks

Two blocks via `defineBlock` (module-kit/src/define.ts) registered in index.ts:37-40.

**upcoming-shows** — config `{heading: string (max120), limit: int 1..20}` (schema.ts:11-16, symmetric — no defaults, defaults at `defineBlock.default` :15). `Render.tsx` is pure: reads `props.data` (cast to `UpcomingShowsRenderData = {rows, timezone}`), renders list with `<AssetImageBare storageKey>` thumbnails. `Editor.tsx` (`'use client'`) edits heading+limit only (no oRPC). `useData.ts` (`'use client'`) is the client-canvas path: `useQuery` → `modules.shows.listUpcomingWithCovers({limit})`, mirrors the server loader's shape. Server path = `loadUpcomingShowsBlockData` in loaders.ts.

**featured-show** — pointer config `{showId: string}` (schema.ts:12-14, deliberately NOT `.uuid()` so the empty-string default validates). `Render.tsx` has three states: no showId picked / showId unresolved / hero band (cover, date, title, venue, "View details" + "Get tickets"). `Editor.tsx` is a dropdown over `modules.shows.list({includePast:true})`. `useData.ts` reaches `modules.shows.getWithCover({id})`.

Both blocks demonstrate the dual server-loader vs client-useData split feeding the same `data` prop on `Render` (module-kit/src/types.ts:74-78, 111-131). `page_blocks.config` stores the block config; `page_blocks.module_version` snapshots `manifest.version` on insert for forward-migration.

## DOC/CODE DRIFT FOUND
- modules.mdx:516-536 shows schema with index `m_shows_shows_tenant_starts_idx` on `(tenantId, startsAt)`; code uses `m_shows_shows_tenant_order_idx` on `(tenantId, position, startsAt)`. Doc also omits `position`, `coverAssetId`, `endsAt`, `updatedAt`.
- modules.mdx:572-592 shows `import { router } from '@modules-fm/orpc'` and `export const showsRouter = router({...})`; code exports a plain object and imports procedures from `@modules-fm/module-kit/procedures`.
- modules.mdx:858 shows Manager using `orpc.modules.shows.list.useQuery` (a tanstack-react binding); real Manager uses `useModuleOrpc()` + manual `useQuery`.
- modules.mdx manifest (lines 478-494) lacks `settings: true`, `loading`/`error` route slots, and the `description` differs from code.
- architecture.mdx:617-624 claims tenant-scoped tables "use Supabase RLS as a second line of defence" with a standard `create policy` — FALSE for all app/module tables; only Storage buckets have RLS.
- monorepo.mdx:442 lists `@modules-fm/email` as a dependency and members.ts references it (update_15), but `packages/email` does not exist.

## Reuse for Farrago
EVOLVE STRATEGY (extend-in-place vs migrate): The cleanest path is to grow `shows` INTO `events` rather than fork. The whole module pattern (schema → schemas.ts re-export → registry → routers → route codegen → blocks → dashboard Manager/Settings → settings JSONB) is a faithful template a Farrago `events` implementer copies verbatim. Concretely:

KEEP from shows (1:1 reuse): the table convention (`m_events_events`, id, tenant_id FK cascade first, position for manual order, createdAt/updatedAt); the (tenant_id, slug) unique index for `/events/[slug]` routing and (tenant_id, position, starts_at) sort index; the two-tier read split (direct-Drizzle `server/queries.ts` in `unstable_cache` for SSR + `moduleProcedure` for dashboard/canvas + `public.*` external tier); the `bustShowsTags` cache-tag pattern (`tenant:{id}:events[:{eventId}]`); the Manager (CRUD + dnd reorder + AssetPicker cover + datetime-local + markdown) and Settings (timezone/showPast) UX almost unchanged; the blocks (`upcoming-events`, `featured-event`) with the pure-Render + server-loader/client-useData duality; the route codegen with loading/error slots; the enabledModules guard.

MAP show→event, ADD these columns to the schema: `capacity` int (total seats); `status` enum (draft|published|cancelled|sold_out) — today shows have no status, only date-implied past/upcoming; `visibility`/`membersOnly` boolean or enum (public|members-only|exclusive) for the membership module's free-QR gating; `endsAt` already exists; venue is a free-text string today — Farrago may want a venue ref or lat/lng (the CLAUDE.md mentions Mapbox in the legacy app, but modules-fm has no venue table — keep free-text first, normalize later). Replace the single `ticketUrl` external link with a relationship to ticket tiers/products owned by the TICKETING module — events itself should NOT own products; instead expose `event.id` so ticketing can hang `m_ticketing_tiers(event_id, name, price_cents, capacity, members_only)` off it. Add multiple images (gallery) beyond the single coverAssetId if needed.

The `public.getBySlug` / `public.listUpcoming` tier already exists and is exactly what an anonymous buyer flow on the tenant site needs to read event + tier data client-side at checkout time. The `defineBlock` useData/server-loader split is the model for a `buy-tickets` block. The settings JSONB + per-module updateSettings pattern is reusable for event-module config (default timezone, RSVP toggle, etc.).

## Gaps for Farrago
- MODULE-TO-MODULE DEPENDENCIES DO NOT EXIST. There is no `dependsOn`/`requires` field on ModuleCapabilities (packages/db/src/schema/core.ts:85-126), no enable-ordering, no shared-type contract, and architecture.mdx:615 explicitly says 'Modules never reference another module's tables directly — cross-module interaction goes through oRPC' but provides NO mechanism. ticketing→events and membership→ticketing+events need: (a) a way to declare a dependency, (b) enable-time validation that the dependency is enabled, (c) a typed cross-module read path (ticketing reading event rows). Today the only cross-module seam is that all module routers are merged in routers.ts/moduleRouters, so module B could in theory call module A's oRPC — but it's untyped/undocumented and SSR loaders bypass oRPC entirely.
- PAYMENTS: zero Stripe anything. No stripe SDK, no Stripe Connect, no checkout, no PaymentIntent/webhook handling. shows only links out via a free-text ticketUrl. The capabilities type has `server.webhooks?: string[]` and the architecture references `api/modules/[moduleSlug]/webhooks/[hookSlug]/route.ts` (architecture.mdx:399) but NO module uses it and no handler infra exists.
- EMAIL: `@modules-fm/email` is referenced in docs (monorepo.mdx:442) and members.ts (update_15) but `packages/email` does NOT exist. No React Email, no Resend/SMTP wiring (architecture.mdx:997 mentions Mailpit for dev only). Ticket-delivery and membership emails are fully greenfield.
- QR + PDF: no qrcode, no @react-pdf, no PDF generation, no ticket-rendering anywhere. Door scanner, QR per ticket, PDF ticket, guestlist export all need new infra.
- CRON: capabilities.server.cron exists and sync.ts regenerates vercel.json cron entries (architecture.mdx:831) but NO module declares cron and there is no cron handler. Membership renewal reminders / subscription reconciliation would need this.
- ANONYMOUS BUYER / NON-MEMBER CHECKOUT: the procedure model is tenant-member-auth (moduleProcedure) OR host-resolved-public (publicTenantProcedure, no user). There is no buyer-identity / order / customer concept. Ticketing needs an order table keyed to an email (not a tenant member), and membership needs end-user (fan) accounts distinct from tenant members — the members router is tenant-staff only and its invite/role mutations are NOT_IMPLEMENTED.
- RLS: docs promise RLS as a DB-level backstop but it is absent on every app/module table. If ticketing/membership store payment-adjacent or PII data, the team should decide whether to add real RLS or accept application-only scoping (current reality).
- RECURRING SUBSCRIPTIONS: no subscription/membership entity, no billing-cycle handling, no Stripe Customer/Subscription, no member-login portal, no 'My Tickets' surface. Entirely new.
- INTER-MODULE FK / CASCADE: events owns coverAssetId without an FK (best-effort cleanup). Ticketing tiers referencing event_id, and tickets referencing orders, will need a cross-module FK or a documented best-effort cascade policy that the platform currently has no convention for.
- STATUS/INVENTORY: shows has no capacity/status/sold-count; ticketing requires atomic inventory decrement on purchase (capacity vs tickets sold), which needs transactional handling the shows reorder transaction hints at but no inventory pattern exists.

## Citations
- `packages/modules/src/shows/schema.ts:42-67` — m_shows_shows table, columns, tenant_id FK cascade, ticketUrl is the only ticketing concept, coverAssetId not an FK
- `packages/modules/src/shows/schema.ts:63-66` — Indexes: unique (tenant_id, slug) and (tenant_id, position, starts_at)
- `packages/db/drizzle/0002_tenant_assets_bucket.sql:24` — No RLS on module tables; tenant scoping is application-level only; RLS exists only on storage buckets
- `packages/modules/src/shows/server/orpc.ts:80-339` — oRPC router: CRUD + reorder + updateSettings + public sub-router; plain object export; local updateSettings because core is stubbed
- `packages/modules/src/shows/server/orpc.ts:74-78` — Cache-tag busting strategy on mutations
- `packages/modules/src/shows/server/queries.ts:29-105` — Direct-Drizzle SSR query helpers, tenantId-first, used inside unstable_cache
- `packages/modules/src/shows/server/loaders.ts:69-135` — Server-only block loaders pre-resolve cover storageKey; registered in SERVER_BLOCK_LOADERS
- `packages/orpc/src/procedures.ts:190-259` — Procedure ladder; moduleProcedure adds tenant_modules enabled check; publicTenantProcedure resolves from Host
- `packages/modules/src/shows/dashboard/Manager.tsx:158-410` — Dashboard Manager CRUD + dnd reorder + AssetPicker + datetime-local form
- `packages/modules/src/shows/dashboard/Settings.tsx:55-152` — Settings panel parses initialSettings via settingsSchema, saves via updateSettings
- `packages/modules/src/shows/settings.ts:18-48` — settingsSchema: timezone, showPastShows, defaultDescription with defaults
- `packages/modules/src/shows/manifest.ts:33-67` — Manifest declares mountPath /shows + pages with loading/error slots + server.orpc + schema.prefix + settings
- `packages/modules/scripts/module-routes-codegen.ts:103-192` — Route codegen materializes layout/page/loading/error shims with enabledModules guard; tree gitignored
- `packages/modules/src/shows/routes/ShowsIndex.tsx:18-73` — ShowsIndex SSR: resolveTenant, unstable_cache, honors showPastShows/timezone
- `packages/modules/src/shows/routes/ShowPage.tsx:20-85` — ShowPage SSR: AssetImage cover, Markdown description, ticketUrl CTA
- `packages/modules/src/shows/blocks/upcoming-shows/useData.ts:46-70` — upcoming-shows block: pure Render via data prop, client useData via listUpcomingWithCovers
- `packages/modules/src/shows/blocks/featured-show/useData.ts:46-69` — featured-show block: pointer config showId, getWithCover client path
- `packages/db/src/schema/core.ts:85-126` — ModuleCapabilities supports server.webhooks and server.cron but shows uses neither; no dependsOn field
- `packages/modules/src/registry.ts:29-45` — Adding a module is registry + routers + schemas edits only; apps/web not hand-edited
- `packages/modules/src/routers.ts:18-26` — moduleRouters composition exposes shows/stream routers to appRouter
- `apps/docs/content/docs/architecture.mdx#row-level-security:615` — Modules never reference another module's tables directly — cross-module via oRPC (no actual mechanism)
- `apps/docs/content/docs/architecture.mdx#row-level-security:617-624` — Docs claim RLS as second line of defence — drift, no RLS in code
- `apps/docs/content/docs/architecture.mdx:213` — shows exercises every surface except webhooks/cron which tickets module would add later
- `apps/docs/content/docs/modules.mdx#3-shows-full-feature-module:516-536` — Doc schema index/columns drift from code
- `apps/docs/content/docs/modules.mdx#orpc-router-the-full-crud-surface:572-592` — Doc router uses router({}) wrapper; code uses plain object + module-kit procedures
- `packages/orpc/src/routers/members.ts:5-48` — @modules-fm/email referenced but packages/email does not exist; members.invite NOT_IMPLEMENTED
- `packages/db/src/schema/core.ts:351-367` — tenant_modules.settings JSONB stores per-tenant settings; tenant_modules PK (tenant_id, module_slug)
