# 02 — The `events` module (EVOLVE `shows` in place)

> Part of the Farrago-on-modules.fm design set. Siblings: [[README]] · [[00-overview]] · [[01-current-architecture]] · **02-events-module** · [[03-ticketing-module]] · [[04-memberships-module]] · [[05-platform-upgrades]] · [[06-roadmap-risks]] · [[07-open-questions]] · [[update_01]]

The `events` module is the foundation of all three Farrago modules: it owns the canonical event record. Ticketing hangs ticket tiers off `event.id`; memberships gate free QR access by reading event `visibility`. This doc covers **only** the event record and its surfaces — it owns **no payments, no Stripe, no QR, no email**. Cross-module dependency mechanics live in [[05-platform-upgrades]]; the ticketing relationship lives in [[03-ticketing-module]].

---

## Recommendation (decision-ready)

**Evolve the existing `shows` module into `events` in place** — rename the slug, mount path, and table; keep the entire `shows` pattern (two-tier reads, Manager/Settings, blocks, route codegen, cache tags); add three columns (`capacity`, `status`, `visibility`); and **remove the single external `ticketUrl`** in favour of exposing `event.id` so the ticketing module can attach ticket tiers. This is the path the user chose (evolve-in-place, not a new module). It is low-risk because there is little existing `shows` data to migrate, and the `shows` module is the platform's reference "full-feature" module — every seam Farrago needs (CRUD, public reads, blocks, dashboard, settings, cache tags) already exists and is battle-tested (`packages/modules/src/shows/*`).

The only judgement call inside this doc is the rename mechanics (slug + mountPath + table rename is a coordinated migration touching the catalog, codegen outputs, and existing `tenant_modules`/`page_blocks` rows). Everything else is additive. **No apps/web hand-edits** are required — the rename flows entirely through registry/schemas/package.json edits + `pnpm modules:sync` codegen.

> Sign-off needed: the table rename + data migration on prod (flag for the human; do not auto-apply — see migration note). The new enum columns are routine drizzle migrations.

---

## 1. The decision: evolve, not fork

`shows` is the platform's reference module and already declares `category: 'events'`, ships a full CRUD oRPC router, two blocks, public routes, and a Manager/Settings dashboard (`packages/modules/src/shows/manifest.ts:33-67`; full anatomy in [[01-current-architecture]]). Forking to a brand-new `events` module would duplicate ~8 files verbatim and orphan the `shows` catalog row. Evolving in place keeps one module, one catalog row, one mount path.

What changes vs what stays:

| Aspect | `shows` today | `events` (evolved) |
|---|---|---|
| Module slug | `shows` | `events` |
| Mount path | `/shows` | `/events` |
| Table | `m_shows_shows` | `m_events_events` (rename) |
| Schema prefix | `m_shows_` | `m_events_` |
| Blocks | `upcoming-shows`, `featured-show` | `upcoming-events`, `featured-event`, **+ `event-detail` (buy-tickets CTA)** |
| Columns | id, tenantId, slug, title, startsAt, endsAt, venue, city, country, description, **ticketUrl**, coverAssetId, position, timestamps | same **minus `ticketUrl`**, **plus `capacity`, `status`, `visibility`** |
| Two-tier reads | queries.ts + orpc.ts + public.* | **kept 1:1** |
| Manager/Settings | CRUD + dnd + AssetPicker + timezone/showPast | **kept 1:1** (form swaps ticketUrl for status/capacity/visibility selects) |
| Cache tags | `tenant:{id}:shows[:{id}]` | `tenant:{id}:events[:{id}]` |
| Payments | external `ticketUrl` link | **none** — exposes `event.id` for [[03-ticketing-module]] |

---

## 2. Rename mechanics (slug → mountPath → table → codegen → CI)

The rename is a coordinated set of edits in `packages/modules` + `packages/db` migrations + one `pnpm modules:sync`. There are **zero apps/web hand-edits** — the route tree under `apps/web/app/s/[host]/(modules)/` is gitignored and codegen-owned (`apps/web/app/s/[host]/(modules)/.gitignore:1-12`), and codegen will delete the old `shows/` shim tree and emit a new `events/` tree (it only deletes files starting with `GENERATED_HEADER`, so this is safe — `module-routes-codegen.ts:36-37, 224-232`).

### 2.1 Directory + manifest
1. Rename the package dir `packages/modules/src/shows/` → `packages/modules/src/events/`.
2. In `manifest.ts`: `slug: 'shows' → 'events'`, `routes.mountPath: '/shows' → '/events'`, `schema.prefix: 'm_shows_' → 'm_events_'`, `name`/`description` copy, and rename the page export names if desired (`ShowsIndex → EventsIndex`, etc. — purely cosmetic; the codegen reads the `page` string from the manifest, `module-routes-codegen.ts:321-326`). Bump `version` (a breaking change to block slugs).
3. Update block slugs in the manifest `capabilities.blocks` array and the `defineBlock` registrations (`index.ts`) — `upcoming-shows → upcoming-events`, `featured-show → featured-event`, add `event-detail`.

### 2.2 Schema (table rename — see §4)
`schema.ts`: `export const events = pgTable('m_events_events', {...})`. Drizzle-kit treats a `pgTable` name change as a **rename** in the generated migration *only if you guide it*; in practice drizzle-kit may emit drop+create. **Author the rename SQL by hand** (`ALTER TABLE m_shows_shows RENAME TO m_events_events;` + index renames) to preserve data — see the migration note in §4.

### 2.3 Wiring (one line each)
- **registry.ts** — `MODULE_REGISTRY` key/import `shows → events` (`packages/modules/src/registry.ts:29-45`). One line.
- **routers.ts** — `moduleRouters.shows → moduleRouters.events` so `appRouter.modules.events.*` resolves (`packages/modules/src/routers.ts:18-26`). One line. (The oRPC namespace changes from `modules.shows.*` to `modules.events.*` — the Manager/blocks call this via `useModuleOrpc()`, so update the narrowed client shape in `Manager.tsx`/`useData.ts` accordingly.)
- **schemas.ts** — `export { events } from './events/schema'` replacing the `shows` line (`packages/modules/src/schemas.ts:19`). One line; this is what makes drizzle-kit see the table (`packages/db/drizzle.config.ts:40` reads `../modules/src/schemas.ts` off disk).
- **server-loaders.ts** — rekey the two block loaders `upcoming-shows → upcoming-events`, `featured-show → featured-event` (`packages/modules/src/server-loaders.ts:33`), add the `event-detail` loader if it needs one.
- **package.json** (`packages/modules`) — the per-subpath `exports` map entries `./shows/*` → `./events/*` so `@modules-fm/modules/events/routes`, `/schema`, etc. resolve (the route shims re-export from `@modules-fm/modules/<slug>/routes`).

### 2.4 `pnpm modules:sync` regenerates everything
Running `pnpm modules:sync` (`packages/modules/scripts/sync.ts`):
- **Catalog row** — upserts a `modules` row keyed on `slug` (`onConflictDoUpdate`). Because the slug changed `shows → events`, this **inserts a new `events` row**; the old `shows` row is orphaned (and any `tenant_modules`/`page_blocks` rows still FK to `shows`). The migration must repoint those rows (§4) and delete the stale `shows` catalog row.
- **mount-paths.ts** — regenerates `RESERVED_MOUNT_PATHS`; `/shows` is replaced by `/events` (today the set is `/music`, `/share`, `/shows` — mount-paths.ts:20-24). Mount-path uniqueness is reserved at write time.
- **vercel.json** — regenerated (no cron for events, so no change beyond path).
- **Route shim tree** — deletes `apps/web/app/s/[host]/(modules)/shows/` and emits `.../events/` with `layout.tsx` (the `resolveTenant + enabledModules.includes('events')` guard, `module-routes-codegen.ts:280-312`), `page.tsx`/`loading.tsx`/`error.tsx` per page.
- **JSON-Schema snapshots** — re-snapshots each block schema + the settings schema (Zod → JSON Schema) onto the new catalog row.

### 2.5 CI drift checks
Three CI checks enforce consistency after the rename and will fail the PR if the codegen output drifts from disk:
- **check-mount-paths** — `/events` is unique, `/shows` is gone.
- **check-vercel-json** — `vercel.json` matches the regenerated output.
- **check-module-routes** — the on-disk `(modules)/events/` tree matches codegen and no orphan `shows/` shims remain.

So the rename PR must include the codegen outputs (mount-paths.ts, vercel.json) committed alongside the source edits.

```
shows → events rename (edits, then one sync):
  packages/modules/src/events/manifest.ts   slug/mountPath/prefix/blocks
  packages/modules/src/events/schema.ts     pgTable('m_events_events')
  packages/modules/src/registry.ts          1 line
  packages/modules/src/routers.ts           1 line
  packages/modules/src/schemas.ts           1 line
  packages/modules/src/server-loaders.ts    rekey loaders
  packages/modules/package.json             exports ./events/*
  packages/db/drizzle/00NN_*.sql            HAND-AUTHORED rename + repoint (§4)
        │
        └── pnpm modules:sync ──> catalog row (events) · mount-paths.ts · vercel.json
                                  · (modules)/events/ shim tree · JSON-Schema snapshots
        └── pnpm db:migrate ────> apply the hand-authored rename SQL
```

> The catalog-slug-change orphaning is the subtle part: `tenant_modules.module_slug` and `page_blocks.module_slug` FK the `modules` catalog row (`packages/db/src/schema/core.ts:357-359, 400-402`). The hand-authored migration must `UPDATE … SET module_slug='events' WHERE module_slug='shows'` for both, then delete the stale catalog row — sequenced so the new `events` catalog row exists first (sync before the repoint, or repoint inside the same migration after a manual catalog insert). Flag this ordering explicitly for the human.

---

## 3. Evolved schema — keep, add, remove

### KEEP (1:1 from `shows`, `packages/modules/src/shows/schema.ts:42-67`)
- `id` uuid PK defaultRandom; `tenantId` uuid NOT NULL → `tenants.id` ON DELETE CASCADE (first col after id — platform convention).
- `slug`, `title`, `startsAt` (NOT NULL), `endsAt` (nullable), `venue` (NOT NULL free-text), `city`, `country`, `description` (markdown).
- `coverAssetId` uuid nullable — loose ref to `assets.id`, **no FK** (best-effort cleanup, orphans accepted as v1 — `schema.ts:24-27`). Reuse verbatim for event cover art.
- `position` int default 0 — dnd reorder override.
- `createdAt`/`updatedAt`.
- **Indexes:** `(tenantId, slug)` UNIQUE for `/events/[slug]` routing; `(tenantId, position, startsAt)` for the canonical sort (manual position, then chronological). Renamed to `m_events_events_*`.

### ADD
- **`capacity` int nullable** — total event headcount cap. `events` stores the number; **inventory accounting (capacity vs tickets sold) lives in [[03-ticketing-module]]**, which sums tiers/tickets against this. `events` does not decrement anything.
- **`status` enum `event_status` (`draft | published | cancelled | sold_out`)** — today `shows` has no status, only date-implied past/upcoming. `draft` = hidden from public reads; `published` = live; `cancelled`/`sold_out` = visible with a banner, no checkout. Public read helpers (§5) filter `status='published'` (or include `sold_out`/`cancelled` for display, never `draft`).
- **`visibility` enum `event_visibility` (`public | members_only | exclusive`)** — `public` = anyone; `members_only` = listed to members, gated checkout; `exclusive` = hidden from non-members entirely. **This is just a DATA FLAG here** (see §7) — `events` records intent; ticketing/membership enforce it server-side. Mirrors the existing `m_stream_*` `visibility` enum pattern (`stream/schema.ts:65-68`), which the platform already filters in app code (no RLS).

`pgEnum` is the established pattern (`stream/schema.ts:65-68, 162-165`; core enums `core.ts:17-39`).

### REMOVE
- **`ticketUrl`** — the only ticketing concept in `shows` today is a single external link (`schema.ts:57`). It is deleted. Instead, **`events` exposes `event.id`** and the ticketing module hangs `m_ticketing_ticket_types(event_id, …)` off it (loose uuid reference, mirroring `coverAssetId` — no cross-module FK by default; the dependency is declared via `dependsOn` per [[05-platform-upgrades]]). The "Get tickets" CTA is rendered by the new `event-detail` block / `EventPage` route, which links into ticketing's checkout surface.

> The `featured-show` Render and `ShowPage` currently render a "Get tickets" button from `ticketUrl` (`shows/routes/ShowPage.tsx:20-85`). After removal, those CTAs link to ticketing instead (or render nothing if ticketing is disabled — a graceful-degradation point: events must render fine standalone, since a tenant can enable `events` without `ticketing`).

---

## 4. Illustrative Drizzle sketch + migration note

> **Illustrative only — NOT to apply.** Final column names/nullability subject to review; this shows shape, not the migration.

```ts
// packages/modules/src/events/schema.ts  (evolved from shows/schema.ts)
import { pgTable, uuid, text, integer, timestamp, index, uniqueIndex, pgEnum } from 'drizzle-orm/pg-core';
import { tenants } from '@modules-fm/db/schema'; // tenants FK target

export const eventStatus = pgEnum('event_status', ['draft', 'published', 'cancelled', 'sold_out']);
export const eventVisibility = pgEnum('event_visibility', ['public', 'members_only', 'exclusive']);

export const events = pgTable('m_events_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),     // first col after id — convention
  slug: text('slug').notNull(),
  title: text('title').notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  venue: text('venue').notNull(),
  city: text('city').notNull(),
  country: text('country'),
  description: text('description'),                               // markdown
  coverAssetId: uuid('cover_asset_id'),                          // loose ref to assets.id, NO FK
  // --- ADDED ---
  capacity: integer('capacity'),                                 // headcount cap; ticketing does the math
  status: eventStatus('status').notNull().default('draft'),
  visibility: eventVisibility('visibility').notNull().default('public'),
  // --- REMOVED: ticketUrl ---
  position: integer('position').notNull().default(0),            // dnd reorder
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  tenantSlugIdx: uniqueIndex('m_events_events_tenant_slug_idx').on(t.tenantId, t.slug),
  tenantOrderIdx: index('m_events_events_tenant_order_idx').on(t.tenantId, t.position, t.startsAt),
}));

export type Event = typeof events.$inferSelect;
export type NewEvent = typeof events.$inferInsert;
```

**Migration note (HAND-AUTHORED SQL — flag for human, do NOT auto-apply to prod).** Drizzle-kit will try to emit drop+create when the `pgTable` name changes, which destroys data. Author SQL by hand to preserve the (small but real) existing `shows` data:

```sql
-- 1. create the two enums
CREATE TYPE event_status AS ENUM ('draft','published','cancelled','sold_out');
CREATE TYPE event_visibility AS ENUM ('public','members_only','exclusive');

-- 2. rename table + indexes (preserves rows + FK cascade)
ALTER TABLE m_shows_shows RENAME TO m_events_events;
ALTER INDEX m_shows_shows_tenant_slug_idx  RENAME TO m_events_events_tenant_slug_idx;
ALTER INDEX m_shows_shows_tenant_order_idx RENAME TO m_events_events_tenant_order_idx;

-- 3. add new columns (existing rows backfill to defaults)
ALTER TABLE m_events_events ADD COLUMN capacity integer;
ALTER TABLE m_events_events ADD COLUMN status     event_status     NOT NULL DEFAULT 'published'; -- existing shows are live
ALTER TABLE m_events_events ADD COLUMN visibility event_visibility NOT NULL DEFAULT 'public';

-- 4. drop the obsolete external link
ALTER TABLE m_events_events DROP COLUMN ticket_url;

-- 5. repoint catalog references (run AFTER the new 'events' catalog row exists)
UPDATE tenant_modules SET module_slug = 'events' WHERE module_slug = 'shows';
UPDATE page_blocks    SET module_slug = 'events' WHERE module_slug = 'shows';
-- (block_slug values upcoming-shows/featured-show on page_blocks also need rekeying,
--  or handle via runMigrations block-config migration on version bump)
DELETE FROM modules WHERE slug = 'shows';
```

Note the backfill default for `status` is `'published'` for *existing* shows (they were already live), while the *schema default* for new rows is `'draft'` — these intentionally differ. Sequence step 5 carefully: the `events` catalog row must exist (via `pnpm modules:sync`) before the `tenant_modules`/`page_blocks` repoint, and the `shows` catalog row deleted last. CI's migrate-prod runs `db:migrate` then `modules:sync` on main; for a slug rename you likely want to run sync (to create the `events` catalog row) **before** the repoint migration applies — confirm the ordering with the human (this is the one genuinely fiddly migration in the whole plan).

---

## 5. Public read surface (what anonymous buyers + members need)

`shows` already ships a `public.*` sub-router via `publicTenantProcedure` (host-resolved tenant, no auth, never trusts client tenant id — `shows/server/orpc.ts:312-338`; `procedures.ts:227-259`). **Keep it, rename it, and extend it to honour the new flags:**

- **`events.public.listUpcoming`** — `startsAt >= now`, `status IN ('published','sold_out','cancelled')` (never `draft`), ordered `position asc, startsAt asc`. For an anonymous visitor on `events.farrago.club`, this lists public + (optionally) members_only events. The **visibility filter is applied here as a data filter**, but full enforcement of members_only/exclusive is the consumer's job (ticketing blocks checkout; membership decides what a member sees) — see §7.
- **`events.public.getBySlug`** — single event by `(tenant, slug)`, used by the `event-detail` page and the ticketing checkout flow to read event + (via ticketing) tier data client-side at purchase time.

This public tier is exactly the seam the anonymous buyer flow needs: `/api/orpc` is exempt from the middleware rewrite (`middleware.ts:70-80`), so a checkout-page POST on the custom domain reaches the handler with the right Host. **SSR routes still read via the direct-Drizzle `queries.ts` helpers in `unstable_cache`** (the `public.*` tier is a stable external API, NOT used by SSR — same two-tier split as today). The two-tier reads are kept verbatim:

- `server/queries.ts` — `loadUpcomingEvents(tenantId, limit?)`, `loadAllEvents`, `loadEventBySlug`, `loadEventById` — direct Drizzle, tenantId-first, wrapped in `unstable_cache` for SSR. Add the `status`/`visibility` WHERE clauses here.
- `server/orpc.ts` — `moduleProcedure('events')` CRUD + `reorder` + `updateSettings` + `public.*`. Cache busting via `bustEventsTags`: `tenant:{id}` + `tenant:{id}:events` (+ `tenant:{id}:events:{eventId}` on update/remove). Same as `bustShowsTags` (`shows/server/orpc.ts:74-78`).

---

## 6. Blocks (page-builder surfaces)

Two evolved + one new, all following the pure-`Render` + server-loader/client-`useData` duality (`module-kit/src/types.ts:74-78, 98-132`):

- **`upcoming-events`** (was `upcoming-shows`) — list block. Config `{heading, limit}`. Pure `Render` reads `props.data` (rows + timezone); server loader = `loadUpcomingEventsBlockData` (pre-resolves cover `storageKey`); client `useData` calls `modules.events.listUpcomingWithCovers`. Filters to `status='published'`, public/visible events. (`shows/blocks/upcoming-shows/*`.)
- **`featured-event`** (was `featured-show`) — pointer block, config `{eventId}` (NOT `.uuid()` so empty-string default validates — `featured-show/schema.ts:12-14`). Three Render states (none / unresolved / hero band). The hero band's CTA changes from a `ticketUrl` link to a link into the ticketing checkout (or "View details" → `event-detail`).
- **`event-detail` / buy-tickets CTA (NEW)** — config `{eventId, ctaLabel?}`. Renders the full event (cover, date, venue, markdown description) plus a **"Get tickets" CTA that links into the ticketing module's checkout surface** for that `event.id`. This block is the bridge to [[03-ticketing-module]]: it reads only `events` data (event row + cover) here; the actual tier list/checkout is rendered by a ticketing block or route. If ticketing is disabled for the tenant, the CTA degrades gracefully (hidden or "details only"). The CTA target is resolved from the ticketing mount path — events does NOT import ticketing tables; it just links by URL/`event.id`.

> The cross-module *link* (events → ticketing) is by URL + `event.id`, not a code import. The dependency direction is **ticketing depends on events** (ticketing imports event rows), not the reverse — so events stays standalone-enableable. See [[05-platform-upgrades]] for `dependsOn` and the sanctioned cross-module read path.

---

## 7. Visibility/members_only is DATA here; ENFORCEMENT lives elsewhere

This is the single most important boundary in this doc. `events.visibility` and `event.capacity` are **declarations of intent stored on the event row**. The `events` module itself does **no auth-gating and no inventory math**:

- **Public listing filter** (data, in `events`): `public.listUpcoming`/SSR queries filter out `draft` and may filter `exclusive` from anonymous responses. This is a coarse data filter, not security.
- **Members-only / exclusive gating** (enforcement, in [[04-memberships-module]]): whether a *given member* may see/buy an `exclusive` event is decided server-side by the membership module reading the member's subscription state. The membership "free QR per event" flow reads `event.visibility` to decide eligibility.
- **Checkout gating** (enforcement, in [[03-ticketing-module]]): ticketing blocks checkout on a `members_only`/`exclusive` event for a non-member, and refuses to mint beyond `capacity`. The atomic inventory decrement (capacity vs tickets sold) is ticketing's transaction, not events'.

Because there is **no RLS on app/module tables** (verified — tenant isolation is app-layer `eq(tenantId, …)` only; [[01-current-architecture]] / database findings), all of this enforcement is server-side application logic in the consuming modules' procedures. `events` contributes the flag; the consumer enforces it. This keeps `events` payments-free, auth-free beyond the operator CRUD, and independently enableable.

---

## 8. Dashboard Manager / Settings (reuse 1:1)

- **Manager** (`dashboard/Manager.tsx`) — kept almost unchanged: TanStack Query `list`, `ShowFormDialog` → `EventFormDialog`, `@dnd-kit` reorder, `AssetPicker` cover, `datetime-local` start/end, markdown description. **Form field swap:** remove the `ticketUrl` input; add a `status` select (draft/published/cancelled/sold_out), a `capacity` number input, and a `visibility` select (public/members_only/exclusive). Mutations still bust `['events','list']` and the cache tags.
- **Settings** (`dashboard/Settings.tsx`) — kept: `timezone` NativeSelect, `showPastShows → showPastEvents` Switch, `defaultDescription`. Saves via `modules.events.updateSettings` → `tenant_modules.settings` JSONB (core `tenantModules.updateSettings` is a stub; each module ships its own — `shows/server/orpc.ts:291-308`). Optionally add a default-visibility setting.

Both mount via the generic dashboard module-detail page (`getModule('events')` → `mod.dashboard.Manager/Settings`) — **no apps/web edits** (`dashboard/(shell)/modules/[moduleSlug]/page.tsx:29-139`).

---

## 9. This module has NO payments

To be explicit: `events` ships **no Stripe, no checkout, no QR, no PDF, no email, no webhooks, no cron**. It exercises only the CRUD/blocks/routes/settings seams that `shows` already exercises. All money/ticketing concerns are pushed to [[03-ticketing-module]]; all member-identity/recurring-billing concerns to [[04-memberships-module]]; all shared platform plumbing (payments package, email package, `dependsOn`, webhook/cron dispatchers, anonymous-write tier, member identity) to [[05-platform-upgrades]].

---

## Open questions (feed [[07-open-questions]])

1. **Migration ordering for the catalog slug rename** — must `pnpm modules:sync` create the `events` catalog row *before* the `tenant_modules`/`page_blocks` repoint migration runs? CI runs `db:migrate` then `modules:sync` on main; a slug rename may invert that. Confirm the exact sequence (and whether to insert the catalog row by hand inside the migration). This is the riskiest single step.
2. **Block-config repoint on rename** — existing `page_blocks` rows carry `block_slug` `upcoming-shows`/`featured-show` and a `module_version` snapshot. Use a `runMigrations` block-config migration on the version bump, or a one-off SQL `UPDATE`? (Likely the former, since the platform has a `defineMigration`/`runMigrations` mechanism for exactly this.)
3. **`venue` modelling** — keep free-text `venue` (current `shows` model) for v1, or normalize to a `m_events_venues` table / lat-lng for mapping (Farrago's legacy app uses Mapbox)? Recommend free-text first, normalize later — flag if mapping is a near-term need.
4. **`capacity` source of truth** — does `capacity` live on `events` (as proposed) or is it the sum of ticketing tier capacities? Proposed: `events.capacity` is the hard headcount cap; ticketing tiers can sum to ≤ it. Confirm with ticketing's inventory model ([[03-ticketing-module]]).
5. **`exclusive` vs `members_only` semantics** — exact difference (hidden-entirely vs listed-but-gated) and where the line is drawn for anonymous `public.listUpcoming` responses. Needs sign-off with the membership UX ([[04-memberships-module]]).
6. **Graceful degradation when ticketing is disabled** — what does the `event-detail` "Get tickets" CTA render if a tenant has `events` but not `ticketing` enabled? (Hidden vs details-only.) Confirm the default.
7. **Should `events` gain its own `capacity`/`status` even for tenants that never enable ticketing?** (Yes — they're useful as pure display/state, and keep events standalone. Confirm no objection.)
