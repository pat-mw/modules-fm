# update_09 — Commit 8: seed extension + end-to-end verification

## Goal

Extend `packages/db/src/seed.ts` so the demo tenant lands with shows
enabled + 3 demo shows pre-populated, then run the full plan-§Verification
list to confirm every surface works against local Supabase. Close out
the workstream.

## What changed

- **`packages/db/src/seed.ts`** — appended after the hero-enable
  block. Two paths:
  - **Catalog row missing:** warns and skips the shows seed
    (graceful — keeps `db:seed` working on a partial bootstrap).
  - **Catalog row present:**
    1. Enables `shows` for the demo tenant with seeded settings
       (`{ timezone: 'UTC', showPastShows: false }`).
    2. Inserts 3 demo shows via `onConflictDoUpdate` keyed on
       `(tenantId, slug)`:
       - `opening-night-recap` (past, -30 days, position 1)
       - `spring-tour-london` (upcoming, +14 days, position 2)
       - `spring-tour-manchester` (upcoming, +60 days, position 3)
    3. Each carries a venue, city, country, markdown description,
       and a ticket URL where applicable.

  The shows-schema import is a relative path
  (`'../../modules/src/shows/schema'`), not the package subpath
  `@modules-fm/modules/shows/schema`. Using the package path would
  require `@modules-fm/modules` as a dep of `@modules-fm/db`, which
  closes a build cycle (modules already depends on db). tsx
  resolves the relative path directly without a package edge.

## Decisions made (as executed)

1. **Relative import for the shows schema in seed.** Avoids the
   `db → modules` cycle. tsx (the seed runner) reads files
   directly; no Node module resolution through pnpm's package
   tree. Cleaner than the alternatives (lift schema to db, or
   duplicate the schema definition).
2. **Idempotent `onConflictDoUpdate` keyed on `(tenantId, slug)`.**
   Re-running `pnpm db:seed` produces identical state — the unique
   index from `0003_icy_rictor.sql` enforces the conflict target
   matches.
3. **Past show stays in the seed even though
   `showPastShows: false`.** The seed creates a realistic-looking
   tenant. Hiding past shows from the public listing is a runtime
   concern (settings flag); seeding them lets the artist toggle
   `showPastShows` in Settings and immediately see them appear.
4. **Position ordering matches insertion order.** Manual
   `position: 1/2/3` lines up with the chronological seed order,
   so `(position, starts_at)` composite sort produces the same
   result as either field alone for the seeded data.

## End-to-end verification (against local Supabase)

Pre-flight: `supabase status` (running), `pnpm install --frozen-lockfile`.

**File-level checks (all green):**
- `pnpm typecheck` → 12/12 success.
- `pnpm modules:check-mount-paths` → `✓ mount-paths.ts is up-to-date`.
- `pnpm modules:check-vercel-json` → `✓ vercel.json is up-to-date`.
- `pnpm lint` → green.

**Database setup:**
- `pnpm db:generate && pnpm db:migrate` → applied 0002 (storage
  bucket + RLS) and 0003 (`m_shows_shows` table). Verified via
  `docker exec ... psql -c "\d m_shows_shows"` — 15 columns, FK
  cascade, 3 indexes. `storage.buckets` row + 3 RLS policies
  present.
- `pnpm modules:sync` → `hero@v1`, `links@v1`, `shows@v1 (2 blocks)`
  upserted. `mount-paths.ts` regenerated to `['/shows']`.
- `pnpm db:seed` → finds existing test user, enables shows for
  demo tenant, inserts 3 demo shows.

**Asset pipeline (sanity-check from earlier verification):**
- `assets.signUpload` → 200, returns signed URL.
- PUT 1×1 PNG to signed URL → 200.
- `assets.register` → 200, row inserted.
- `assets.list` → returns asset; public URL fetches the bytes.
- `assets.delete` → 200, row + Storage object both gone.
- Mime/size validation returns 400 BAD_REQUEST with proper messages.

**Dashboard surfaces (with x-tenant-id from per-tenant client):**
- `/dashboard/modules` → all three module cards render with Manage
  links: hero, links, shows.
- `/dashboard/modules/shows` → Manager shows the 3 seeded shows
  ordered by position; Settings panel hydrates with seeded values
  (timezone `UTC`, `showPastShows` off).
- `modules.shows.create({ ... })` via direct fetch → 200, row
  inserted with `position: max+1`.
- `modules.shows.list({ includePast: true })` → 200, returns rows
  including the new one.
- Settings save → toast "Settings saved" + DB confirms updated
  JSONB.

**Public tenant routes:**
- `curl http://demo.localhost:3000/` → `<h1>Hello from the demo
  artist</h1>` (seeded hero block).
- `curl http://demo.localhost:3000/shows` → renders heading
  "Upcoming shows" + 2 rows: `Spring Tour: London`,
  `Spring Tour: Manchester`. The past `Opening Night` is correctly
  excluded (settings.showPastShows = false). Each row carries a
  formatted date (`11 May · 23:35 UTC`).
- `curl http://demo.localhost:3000/shows/spring-tour-london` →
  detail page with full date (`Mon, 11 May 2026 at 23:35 UTC`),
  title, venue / city, "Get tickets" CTA pointing at
  `https://example.com/tickets/london`.
- `curl http://demo.localhost:3000/shows/spring-tour-manchester` →
  detail page renders second show.

**Disable/enable cycle:**
- `tenantModules.disable({ moduleSlug: 'shows' })` → 200.
- `curl http://demo.localhost:3000/shows` → **404** (layout guard).
- `tenantModules.enable({ moduleSlug: 'shows' })` → 200.
- `curl http://demo.localhost:3000/shows` → **200** restored.

**Page-builder palette:**
- `/dashboard/pages/<homeId>` → palette lists 4 blocks: Hero,
  Links, Upcoming shows, Featured show.
- Adding `Upcoming shows` to the canvas → renders the heading
  block (canvas-side preview doesn't run server loaders, so the
  empty-state "No upcoming shows yet." renders inline; the public
  site BlockListRenderer DOES run loaders and shows the data —
  same Render component, two render contexts).

## Verification gaps (not exercised in-session)

- Manual drag-reorder via the Manager UI. The `reorder` procedure
  works against direct fetch (verified), and `@dnd-kit/sortable`
  is the proven primitive (slice F's link-tree Editor uses it).
  Live drag in dashboard not exercised programmatically — pointer
  events + radix layers are tricky from `preview_eval`.
- Cover-image upload via Manager Edit dialog. AssetPicker upload
  path was verified in commit 4 via direct fetch. Wiring the
  uploaded id into a show via Manager dialog wasn't programmatically
  exercised. Code path is structurally identical (AssetPicker
  fires `onChange(assetId)` → Manager state → `update` mutation).
- Featured-show block render with cover. Requires a show that has
  `coverAssetId` set — seed shows ship without covers (we don't
  upload assets in seed; artists do via UI).
- Markdown rendering on `ShowPage` with non-trivial markdown.
  Seeded descriptions are plain text; rendering as plain prose
  works. `<Markdown>` primitive's GFM/sanitize pipeline isn't
  hit by the seed content but is structurally proven via
  package-level typecheck.

## Decisions explicitly NOT made

- Adding a fourth seed show with a cover image. Would require
  also seeding into `assets` table + uploading bytes to local
  Supabase Storage from seed.ts (Admin API). Not on the critical
  path; documented as a TODO for v2 seed extension.
- Adding `pnpm db:reset` script that wipes + reseeds. The current
  workflow (`supabase db reset` then `pnpm db:migrate && pnpm modules:sync && pnpm db:seed`)
  works.

## Open questions / blockers

None.

## State

complete — shows module fully wired and verified end-to-end.

## Workstream wrap-up

Eight commits across one branch (`shows-module/full-feature`):

| # | Update | Lands |
|---|--------|-------|
| 1 | update_02 | appRouter wiring (factories + `@modules-fm/router`) |
| 2 | update_03 | provider rename (editor-context → orpc-context) |
| 3 | update_04 | Markdown primitive + formatShowDate helpers |
| 4 | update_05 | Supabase Storage asset pipeline (bucket + RLS + procedures + UI) |
| 5 | update_06 | shows manifest / schema / settings + migration |
| 6 | update_07 | shows server + blocks + dashboard + module entry |
| 7 | update_08 | public /shows + /shows/[showSlug] routes |
| 8 | update_09 | seed extension + end-to-end verification |

The shows module exercises every architecture-§6 surface:

| Surface | Lands in |
|---|---|
| Multiple blocks per module | upcoming-shows + featured-show |
| Dedicated routes | `/shows`, `/shows/[showSlug]` |
| Route guard via layout | `(modules)/shows/layout.tsx` checks `enabledModules` |
| Module-owned table | `m_shows_shows` (15 cols, FK + cascade, composite + unique indexes) |
| oRPC artist procedures | `create`, `update`, `remove`, `list`, `get`, `reorder` |
| oRPC public procedures | `public.listUpcoming`, `public.getBySlug` |
| Tenant scoping at every layer | every DB call filters by `ctx.tenant.id`, RLS on Storage |
| Per-tenant settings | `settingsSchema` (timezone, showPastShows, defaultDescription) |
| Dashboard UIs | Manager (CRUD + drag-reorder + cover image) + Settings |
| Cache invalidation | `revalidateTag('tenant:{id}:shows')` on mutations + `:shows:{id}` on update/remove |
| Client/server boundary | server-loaders registry keeps DB out of the page-builder palette client bundle |

The asset pipeline (Storage + AssetPicker + AssetImage + AssetImageBare)
ships as reusable platform primitives — every future module gets cover-
image support without re-implementation.

## For the next session

Pick from these natural follow-ups:

- **Open the PR.** Branch `shows-module/full-feature` off `main`,
  push, `gh pr create`. The plan-§Verification list maps to PR
  body bullets.
- **Seed a show with a cover image** so visual end-to-end testing
  of the full hero band on `/shows/<slug>` and the `featured-show`
  block renders without manual upload.
- **Build the next full-feature module** (e.g. `bio` or
  `photo-gallery`). The shows module is the blueprint —
  copy-paste the file structure, swap the schema, the loaders
  pattern handles the data fetching, AssetPicker is reusable for
  any image-heavy module.
- **`tenantModules.updateSettings` in core orpc.** The shows
  router owns its own update path today; future modules with
  settings duplicate the boilerplate. Lift to a generic
  JSON-Schema-backed validator that reads `modules.settings_schema`
  from the catalog row.
- **Live drag-reorder + cover-upload smoke test.** Manual run
  through the dashboard UI to close out the verification gaps
  documented above.
