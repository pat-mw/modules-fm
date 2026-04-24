# update_01 — `mvp-surfaces` workstream kickoff

## Goal

Complete the MVP surfaces called for by `apps/docs/content/docs/*.mdx` but
not yet implemented: the page builder, the dashboard shell + per-module
surfaces, the platform admin pages, the `links` and `shows` modules, and
the `pnpm modules:sync` script. The architecture is demonstrable
end-to-end only once these land — today `/dashboard` is a placeholder
page and the only thing on `demo.localhost:3000` is a single seeded
hero block.

This update is a **workstream kickoff**, not a code change. It lays out
the slice plan below so subsequent sessions pick up one slice per
update. Each slice lands as its own `update_NN.md` in this folder.

## Entry state

`scratchpads/bootstrap/` is the archived scaffolding workstream; treat
`bootstrap/update_19.md` as the last-merged state and only read earlier
`bootstrap/` updates when debugging something the scaffolding phase
specifically built. What it landed:

- Every package: `db`, `env`, `auth`, `ui` (shadcn primitives), `tenant`
  (host parser + resolver), `orpc` (core routers, context, procedure
  middleware), `module-kit` (defineModule / defineBlock / runMigrations),
  `modules` (registry shell + `hero` module end-to-end + `mount-paths.ts`
  + CI drift check), `domains` (Vercel SDK wrapper + dev stub), `email`.
- `apps/web` App Router skeleton: middleware, auth pages, `/dashboard`
  placeholder, oRPC handler, tenant site catch-all at
  `app/s/[host]/[[...slug]]/page.tsx` (fully wires block render +
  migration chain).
- `/dashboard/domains` UI built on the Vercel Platforms `<CustomDomain />`
  and `<DNSTable />` blocks, end-to-end verified against the dev stub.
- `/auth/reset-password/confirm` flow + Supabase redirect allowlist.
- `apps/docs` fumadocs app, with the four canonical docs migrated into
  `apps/docs/content/docs/*.mdx`.
- Seed script driving Supabase Admin API to create dev user + `demo`
  tenant + owner membership + `hero` module enabled + published `home`
  page with one hero block.

## Slice plan

Ordered so each slice unblocks the next. Each slice is one or more
`update_NN.md` files in this folder.

| # | Slice | What it lands | Unblocks |
|---|-------|---------------|----------|
| A | **Dashboard shell** | Nav, `/dashboard` layout chrome, tenant switcher stub (single-tenant for now — server actions re-resolve primary tenant via `tenants.listMine`, per update_17's convention), empty-state pages for `/dashboard/modules`, `/dashboard/pages`, `/dashboard/theme`, `/dashboard/settings`. | Every artist-facing surface below. |
| B | **`/dashboard/modules` UI** | `tenantModules.list` / `.enable` / `.disable` / `.updateSettings` — confirm they exist in `packages/orpc/src/routers/tenant-modules.ts` or add them. UI lists `MODULE_REGISTRY` rows against per-tenant enabled state, with toggle. `/dashboard/modules/[moduleSlug]` renders the module's `dashboard.Manager` + `dashboard.Settings` when present. | Enabling `shows` (otherwise there's no UI to turn it on); per-module dashboard surfaces. |
| C | **`pnpm modules:sync`** | Script (likely `tooling/scripts/modules-sync.ts`) that upserts `modules` catalog rows from each manifest, regenerates `packages/modules/src/mount-paths.ts` exactly the way the CI drift check in `bootstrap/update_15b` expects (don't diverge — the check will fail), and regenerates `vercel.json` cron entries (empty for MVP — none of hero/links/shows declare cron). | `/admin/modules` showing catalog rows that match the code. |
| D | **`/admin/modules` + `/admin/tenants`** | Platform-admin-gated (`profiles.isPlatformAdmin`) routes: module catalog table with status toggle (`active`/`deprecated`/`hidden` from `moduleStatus` enum); tenant list with suspend/restore. Extends the `admin` router in `packages/orpc`. | Admin workflows from architecture §7 & §12. |
| E | **Page builder** | `/dashboard/pages` list + create, `/dashboard/pages/[pageId]` builder: palette of enabled-module blocks, `@dnd-kit` reorder (same package the `links` editor uses — install once, reuse), per-block `Editor.tsx` rendering, debounced save via `pageBlocks.*` oRPC procedures. Render side already works; this is the authoring side. | Demos exercising any module beyond the seeded default home page. |
| F | **`links` module** | `packages/modules/src/links/` per `modules.mdx` §2 — single block, drag-reorderable items. Register in `packages/modules/src/registry.ts`, then `pnpm modules:sync`. | Proves the editor UX pattern for array-shaped block configs. |
| G | **`shows` module (full-feature)** | `packages/modules/src/shows/` per `modules.mdx` §3 — two blocks (`upcoming-shows`, `featured-show`), `/shows` + `/shows/[slug]` routes mirrored under `apps/web/app/s/[host]/(modules)/shows/`, `m_shows_shows` Drizzle table re-exported from `packages/db/src/schema/index.ts`, oRPC artist + public routers, per-tenant `settings` (timezone, showPastShows), dashboard `Manager` + `Settings`. End-to-end verification per getting-started.mdx §10. | The full-feature module archetype is live; future modules (tickets, etc.) are copy-paste variations. |
| H | **Theme editor** | Spun out to `scratchpads/theme-editor/` — scope grew to include preset paste import, first-class Google Fonts picker, dark mode from day one, and an embedded live-site preview iframe. See [`theme-editor/update_01.md`](../theme-editor/update_01.md) for the 7-update slice plan. | One of the three "What's Next" items in getting-started.mdx. |

Dependencies: A→B→C→D are chained. E→F→G can start once A is in place
(F→G both depend on E's builder). H is independent once A is done.

## Ground rules carried forward from `bootstrap/`

Non-obvious decisions/gotchas that would otherwise be re-discovered:

- **Blocks that import app-level server actions live in `apps/web`, not
  `packages/ui`** (bootstrap/update_17). Lifting them to `packages/ui`
  forces a DI shape that upstream registries don't use.
- **Vercel Platforms blocks live in `apps/web`, not `packages/ui`**
  (bootstrap/update_17). They import app-specific server actions —
  lifting them to `packages/ui` would force a DI shape that upstream
  registries don't use. The bootstrap-era CLI workaround
  (handrolled fetches from the registry JSON) is no longer needed:
  the shadcn CLI works in this repo as of `shadcn-cli/update_02`.
  See `apps/docs/content/docs/monorepo.mdx` "Initialising shadcn".
- **Single-tenant server-action convention** (bootstrap/update_17).
  Server actions re-resolve the user's primary tenant via
  `tenants.listMine`; there's no tenant-switcher UI yet. When one
  lands, swap the `buildTenantHeaders()` helper — same signature.
- **Workspace packages must be in `apps/web/next.config.ts`'s
  `transpilePackages`** (bootstrap/update_14/17). Every new
  `@modules-fm/*` package consumed by `apps/web` needs the entry,
  or Next won't compile the workspace source.
- **`apps/docs` is pinned to the v16 fumadocs scaffold versions**
  (bootstrap/update_18). Don't "fix" it back to v15 — the source
  uses v16 API shapes (e.g. `collections/server` import).
- **`@hookform/resolvers` needs zod as a declared peer via
  `pnpm.packageExtensions`** (bootstrap/update_18). Zod 4 from
  fumadocs-core otherwise wins the hoist slot and breaks
  `packages/auth` typecheck. Don't remove that packageExtension.
- **`mount-paths.ts` CI drift check exists** (bootstrap/update_15b).
  `pnpm modules:sync` must regenerate that file with the exact shape
  the CI script already polices — not a similar shape.
- **`addDomain` still doesn't return the row id** (bootstrap/update_17
  open questions). Worth fixing in a sibling update if slice E needs it.
- **Tenant isolation is non-negotiable.** Every server-side data access
  scoped to a tenant via oRPC `tenantProcedure` / `moduleProcedure` /
  `publicTenantProcedure`. Module-owned tables always include
  `tenant_id`. See architecture §5, §12, §13.

## What changed this update

- `scratchpads/mvp-surfaces/update_01.md` — this file. New workstream
  directory created.
- `.claude/commands/warm.md` — Step 1 scratchpad-reading paragraph
  refocused on `mvp-surfaces/update_01.md` + latest update; `bootstrap/`
  labelled archived. Step 3 examples and commit-message example bumped
  to reflect the current workstream.

## Decisions made

- **Split into a new workstream rather than continuing in `bootstrap/`.**
  `bootstrap/` already has 21 updates; another 8 slices would push it
  past 25 files. Splitting means future `/warm` sessions don't carry a
  long scaffolding-era history in context.
- **Slice ordering driven by unblocking, not difficulty.** Dashboard
  shell first because it's the mount point for everything downstream;
  `modules:sync` before admin because admin's module table reads from
  `modules` catalog rows that the sync populates; page builder before
  `links`/`shows` because those modules' blocks need the authoring UX
  to demonstrate anything beyond the seed.
- **`bootstrap/` updates stay put.** Not archived, not moved; refocus is
  achieved by `warm.md` not pointing at them. Keeps git history simple
  and the updates grep-able when we do need to chase a bootstrap-era
  decision.

## Open questions / blockers

None at kickoff. Slice-specific questions land with their own updates.

## State

complete — workstream stood up. Next concrete work is slice A
(Dashboard shell), landing as `update_02.md` in this directory.

## For the next session

Read `scratchpads/mvp-surfaces/update_01.md` (this file) + the latest
`update_NN.md` in this folder. Don't read `bootstrap/` updates unless
chasing a specific scaffolding-era system. Start with slice A
(Dashboard shell) — `update_02.md` — unless the user redirects. Before
starting, verify the local stack: `supabase status` (run `supabase
start` if not up), `pnpm typecheck` (should be 11/11 green), and that
`pnpm db:seed` still produces the dev user + demo tenant + hero block.
Then sketch the nav + layout for the empty-state pages before wiring
any oRPC — slice A is pure UI shell, no new procedures.
