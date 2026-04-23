# update_05 — Slice D: `/admin/modules` + `/admin/tenants`

## Goal

Ship the platform-admin surfaces called for by `update_01.md`'s slice
plan — catalog-status control on the `modules` table
(`active`/`deprecated`/`hidden`) and tenant suspension on `tenants`
(`active`/`suspended`; skip `deleted` for now) — plus the two UIs that
read and mutate them. Land under `apps/web/app/(platform)/admin/` with
the existing `AdminLayout` gate (bootstrap) already checking
`profiles.isPlatformAdmin`.

Reaching the admin area today requires a user with the flag on. Slice
D also flips `pnpm db:seed` to grant the dev user
`isPlatformAdmin = true` so the flow is reachable out of the box.

## Entry state

- Branch: `mvp-surfaces/update-05-admin-pages`, stacked off
  `mvp-surfaces/update-04-modules-sync` (slice C tip). PRs #18 (slice B)
  and #19 (slice C) both still open; #20 for this slice will stack on
  #19 via `--base mvp-surfaces/update-04-modules-sync`.
- `packages/orpc/src/procedures.ts` — `platformAdminProcedure` already
  defined: `authedProcedure` + `profiles.isPlatformAdmin` check, throws
  `forbidden` otherwise. No edits needed.
- `packages/orpc/src/routers/admin.ts` — **half-built**:
  - real: `listTenants` (status filter + limit), `listModules`
    (returns all rows unfiltered), `enums` (surfaces both
    `moduleStatus` and `tenantStatus` for UI dropdowns).
  - stubbed: `publishModule`, `deprecateModule`, `suspendTenant` —
    all throw `notImplemented`.
  - missing: `hideModule` (third value in `moduleStatus` enum),
    `restoreTenant` (invert of suspend).
- `apps/web/app/(platform)/admin/layout.tsx` — real gate: redirects
  non-admins to `/dashboard`, not `/login`, since they're already
  authed. Just wraps `children` with no chrome.
- `apps/web/app/(platform)/admin/page.tsx` — placeholder ("Modules
  catalog and tenant administration will live here"). Proves the gate
  works; slice D replaces it with a real Overview.
- `packages/db/src/seed.ts` — always writes `isPlatformAdmin: false`
  both for the legacy fallback profile and for the main upsert after
  `resolveOwnerUserId`. Slice D flips both to `true`.
- `tenantModules.enable` (slice B) already guards on
  `modules.status === 'active'` — so flipping to `deprecated` or
  `hidden` at the catalog level naturally blocks new enablements
  without any further plumbing.

## Plan

### Server — finish the admin router

File: `packages/orpc/src/routers/admin.ts`.

- **`publishModule({ slug })`** — `UPDATE modules SET status='active', updated_at=now() WHERE slug=$1`, return the row. Throw `notFound` if the catalog row doesn't exist (slug typo / stale UI).
- **`deprecateModule({ slug })`** — same shape, status `deprecated`.
- **`hideModule({ slug })`** — new verb. Same shape, status `hidden`. Not in the stubs today; added so the dropdown covers every enum value rather than a subset.
- **`suspendTenant({ tenantId })`** — `UPDATE tenants SET status='suspended', updated_at=now() WHERE id=$1`, then cache-bust every host the tenant is reachable on (subdomain + active custom domains). Reuse the `bustTenantCaches` pattern from slice B (in `tenantModules.ts`) — lift the helper to a shared spot if the duplication hurts, otherwise copy it locally for now and note the refactor as an open question.
- **`restoreTenant({ tenantId })`** — set status back to `active`, same invalidation.

Tenant-deletion (hard-delete, the third enum value) stays out of slice
D. That's destructive, needs confirmation UX, and should happen
together with per-module `onUninstall` hooks — probably its own slice
or a sibling to slice G.

### Invalidation

- **Module status changes** — *no* cache bust at the catalog level for
  slice D. The `/dashboard/modules` UI reads `tenantModules.list` +
  `MODULE_REGISTRY` live; there's no unstable_cache tag on the modules
  catalog today. If/when a catalog listing does get cached,
  `admin.publishModule` etc. should invalidate it. TODO comment in the
  router near the mutations.
- **Tenant status changes** — bust every host tag the tenant owns
  (subdomain canonical + `customDomains.status='active'`). Matches the
  invalidation table in architecture appendix A ("Tenant suspended /
  restored → all of that tenant's host tags").

### UI

#### `/admin/_components/admin-nav.tsx` (new)

Sticky top nav bar (not a sidebar — the admin area is three pages, a
full-height sidebar would be overkill). Brand mark left, three links
right: Overview (`/admin`), Modules (`/admin/modules`), Tenants
(`/admin/tenants`), plus a small "Back to dashboard" link. Client
component, `usePathname()`-driven active-link style. Follows the shape
of `dashboard/_components/sidebar-nav.tsx` but horizontal.

#### `/admin/layout.tsx` — wrap children in nav

Keep the existing auth/admin gate; wrap the returned JSX with the new
admin nav header.

#### `/admin/page.tsx` — Overview

Real landing page: three summary cards (tenant count, module count,
active/deprecated/hidden breakdown). Data via `admin.listTenants()` +
`admin.listModules()` run server-side once. Quick-link cards into the
two other surfaces.

#### `/admin/modules/page.tsx`

- Server-load `admin.listModules()` + `admin.enums()`.
- One row per DB catalog row: slug, name, version (from DB row),
  category, current status badge, status-change dropdown (`active` /
  `deprecated` / `hidden`) with a submit button next to it.
- Use the DB row as the source of truth for this page — it's the
  admin catalog view. `MODULE_REGISTRY` isn't involved; a module that
  exists in code but hasn't been sync'd yet simply wouldn't appear
  here until `pnpm modules:sync` runs.
- Status change submits a form `POST` → server action in
  `_actions.ts` → oRPC mutation → `revalidatePath('/admin/modules')`.

#### `/admin/tenants/page.tsx`

- Server-load `admin.listTenants()` + `admin.enums()`.
- One row per tenant: slug, name, primary domain, status badge,
  action button (Suspend if active, Restore if suspended).
- Deleted-status rows render read-only with a greyed-out label — no
  actions. (Deletion flow belongs to a later slice.)

#### `/admin/_actions.ts` (new)

Server actions wrapping the five oRPC mutations, built on the
platform-authed caller (no `x-tenant-id` — admin procedures run
without tenant scope). Each ends with `revalidatePath` on the two
admin list routes it affects. Mirrors the shape of
`/dashboard/domains/_actions.ts` minus the tenant-header step.

### Seed — grant admin to dev user

File: `packages/db/src/seed.ts`.

- In `resolveOwnerUserId`'s legacy fallback, change `isPlatformAdmin: false` → `true` on both the insert and the `set` block so a reseed flips the flag if it was previously false.
- In the `main` function's `profiles` upsert, same flip + include in the `set` block so existing profile rows are updated on reseed.
- Log a line: `✓ dev user granted isPlatformAdmin`.

This is local-dev only — the seed is never run against production. A
user deploying needs to grant admin manually via SQL, which is fine
for the platform's one-admin-per-install reality.

### Sidebar cross-reference

`/dashboard/_components/sidebar-nav.tsx` has no admin entry. Add one
*conditional*: if `tenants.listMine` surfaces an `isPlatformAdmin`
flag (it already does via `auth.me` — see `routers/auth.ts:42`),
render an "Admin" link at the bottom of the sidebar. Gate-friendly:
non-admins never see it; admins have a one-click hop into `/admin`
without URL-guessing. Keep it visually separated (subtle divider) so
it doesn't blend into the artist-facing nav.

### No changes

- `packages/db/src/schema/core.ts` — enums already exist.
- `packages/orpc/src/procedures.ts` — `platformAdminProcedure`
  already does what we need.
- `apps/web/middleware.ts` — admin paths are handled by the layout
  gate; middleware's existing tenant-redirect rule already treats
  `/admin/*` as platform-only.

## Verification

### Local (requires Supabase)

1. `pnpm typecheck` — expect 11/11 green.
2. `pnpm modules:check-mount-paths` + `modules:check-vercel-json` —
   both green (regression).
3. `supabase start` → `pnpm db:seed` → expect log line about admin
   flag + dev user now has `isPlatformAdmin=true` in Studio.
4. `pnpm dev`, sign in at `http://localhost:3000/login`, visit
   `/admin` — loads Overview (counts). Sidebar in `/dashboard` has a
   new Admin entry.
5. `/admin/modules` — one row for `hero` with status Active.
   Change status to `deprecated` → badge flips, `pnpm db:seed`-ed
   demo tenant can no longer *enable* it via `/dashboard/modules`
   (existing enablement stays working — hero's already on). Flip
   back to `active`.
6. `/admin/modules` — change `hero` to `hidden` → same enablement
   block, catalog row reflects new status.
7. `/admin/tenants` — one row for the demo tenant, status Active.
   Click Suspend → status flips to Suspended,
   `http://demo.localhost:3000/` starts returning 404 (tenant
   resolver filters `status !== 'active'`). Click Restore → site
   resolves again.
8. Sign out, sign in as a non-admin user (create via `supabase
   status` Studio UI or a second seed pass with
   `isPlatformAdmin=false` override) → visiting `/admin` redirects
   to `/dashboard` (layout gate).

### In sandbox (what I can actually run here)

1. `pnpm typecheck`.
2. Both drift checks with CI-style env.
3. `pnpm build` (or defer to CI).
4. Everything above is verified by the file-level checks only;
   runtime flows land in the verification-gaps sheet for the user to
   execute.

## Decisions made (plan-level)

- **Admin nav is horizontal top bar, not a sidebar.** Three routes
  and an Overview; a full-height sidebar would be visual overhead for
  a sparse area. Revisit if admin grows a dozen screens.
- **`hideModule` + `restoreTenant` verbs added now.** The enum already
  has all three module statuses and two tenant statuses we care
  about; implementing a partial set would leave the dropdown with
  unreachable options and the UI lying about capability.
- **Admin sidebar entry on the dashboard** — conditional on
  `isPlatformAdmin`. Mirror of how product teams typically expose a
  staff-only link. Alternative (separate admin login flow) is more
  infrastructure than the single-operator MVP needs.
- **Seed grants admin unconditionally in dev.** One operator, one
  machine — flipping it via separate env var would be ceremony for
  a solo-dev setup.
- **No catalog-row cache invalidation on module status changes.**
  Today nothing caches the `modules` table; adding bust logic before
  there's a cache to bust invites premature invariants. Leave a TODO
  next to the mutations.
- **Tenant deletion deferred.** Destructive, needs confirmation UX,
  ties into `onUninstall` hooks per architecture §7. Its own slice
  later.

## Open questions / blockers

- **`bustTenantCaches` duplication.** Slice B defined it locally in
  `tenantModules.ts`. Slice D needs the same helper for suspend /
  restore. Lifting it to `@modules-fm/tenant/invalidate` is the
  right long-term home, but would break the "slice D only changes
  admin surfaces" framing. Decision: duplicate for now, flag as a
  refactor in the open questions of this update. Open to promoting
  to a shared helper if the reviewer pushes back.

## What changed

- `packages/orpc/src/routers/admin.ts` — implemented `publishModule`,
  `deprecateModule`, `hideModule`, `suspendTenant`, `restoreTenant`;
  kept `listTenants` / `listModules` / `enums` as-is. Added local
  `listTenantHosts` + `bustTenantCaches` helpers (duplicated from
  `tenantModules.ts` — flagged as open question for refactor).
  Module-status mutations carry a TODO about catalog cache invalidation
  (no cache today to bust).
- `packages/db/src/seed.ts` — dev user is now `isPlatformAdmin: true`
  in both the legacy-fallback profile insert and the main upsert, so
  `/admin/*` is reachable out of the box after `pnpm db:seed`. Log
  line adjusted.
- `apps/web/app/(platform)/admin/layout.tsx` — wraps children in the
  new `AdminNav` + a `<main>` slot. Auth/admin gate unchanged.
- `apps/web/app/(platform)/admin/_components/admin-nav.tsx` (new) —
  sticky horizontal top nav: admin badge, three nav entries
  (Overview / Modules / Tenants), "Back to dashboard" link.
  `usePathname()`-driven active styling, same shape as sidebar nav
  but horizontal.
- `apps/web/app/(platform)/admin/_actions.ts` (new) — server actions
  for all five mutations, each `revalidatePath`s `/admin/*` after the
  oRPC call. `setModuleStatus` is a single entry-point the modules
  page uses from its `<select>` form.
- `apps/web/app/(platform)/admin/page.tsx` — replaced placeholder
  with a real Overview: two summary cards (modules + tenants) with
  status breakdowns via `admin.listTenants` + `admin.listModules`,
  quick-link navigation.
- `apps/web/app/(platform)/admin/modules/page.tsx` (new) — one row
  per `modules` catalog entry. Status badge + dropdown + Update button
  form; server action flips status via `setModuleStatus`. Reads DB
  rows (catalog view), not `MODULE_REGISTRY`.
- `apps/web/app/(platform)/admin/tenants/page.tsx` (new) — one row
  per tenant. Status badge + Suspend/Restore button depending on
  current state. `deleted` rows show "No actions" (deletion flow
  belongs to a later slice).
- `apps/web/app/(platform)/dashboard/layout.tsx` — added
  `auth.whoami` call alongside `tenants.listMine`, threads
  `isPlatformAdmin` down to `Sidebar`.
- `apps/web/app/(platform)/dashboard/_components/sidebar.tsx` — new
  `isPlatformAdmin` prop forwarded to `SidebarNav`.
- `apps/web/app/(platform)/dashboard/_components/sidebar-nav.tsx` —
  renders a divider + Admin link at the bottom of the nav when
  `isPlatformAdmin` is true. `Shield` icon, active styling on
  `/admin*`. Non-admins see nothing — same gate as the layout.
- `scratchpads/mvp-surfaces/update_05.md` — this file.
- `scratchpads/mvp-surfaces/verification-outstanding.md` (new, written
  before implementation) — covers the outstanding local-env
  verification items for PRs #18 and #19, plus #20 added now.
- `.claude/commands/warm.md` — new bullet in Step 1 pointing future
  sessions at `verification-outstanding.md`.

## State

complete — slice D landed. Typecheck 11/11 green; both
`modules:check-mount-paths` and `modules:check-vercel-json` green
(regression); `pnpm build` compiles all three `/admin/*` routes plus
the updated dashboard layout without errors. Runtime flows — status
toggles actually flipping DB rows, suspend actually making hosts
404, admin sidebar entry appearing — need a Supabase-running local
environment and are captured in `verification-outstanding.md` under
PR #20.

## Decisions made (as executed)

- **Admin nav is a horizontal top bar.** Three routes; a full-height
  sidebar was overhead for the surface area.
- **`hideModule` and `restoreTenant` verbs added.** Full enum coverage
  rather than a partial subset; dropdowns now have no unreachable
  options.
- **`setModuleStatus` is a single server-action entry-point** that
  fans out to publish/deprecate/hide. The modules page renders one
  `<select>` + one submit button per row — cleaner than three
  buttons per row.
- **Admin sidebar entry is conditional on `isPlatformAdmin`.** The
  `auth.whoami` call in the dashboard layout is the bottleneck; the
  nav component receives the boolean flag and shows/hides the link.
- **Seed flips admin unconditionally in dev.** One operator, one
  machine — no env var needed.
- **DB rows are the source of truth on `/admin/modules`**, not
  `MODULE_REGISTRY`. This is the catalog view; a module missing from
  the DB (because sync hasn't run) genuinely doesn't show up until
  someone runs sync — which is correct feedback.
- **Tenant deletion stays out of slice D.** Needs confirm UX +
  per-module `onUninstall` hooks; its own slice later.
- **No catalog cache invalidation yet.** Nothing caches the `modules`
  table today; adding bust logic before there's a cache to bust
  invites premature invariants. TODO in the router.

New during implementation:

- **`auth.whoami`, not `auth.me`.** `me` returns just `{ id, email }`
  (typed as `publicProcedure` — it's reused for logged-out rendering).
  `whoami` is `authedProcedure` and includes `isPlatformAdmin` +
  `displayName`. The dashboard layout is always authed — it already
  calls `requireSession()` — so `whoami` is the right fit.
- **Lucide `Shield` icon for the admin link.** Visually distinct from
  the artist-facing nav entries, signals "different scope".

## Open questions / blockers

- **`bustTenantCaches` / `listTenantHosts` duplication.** Now in two
  routers (`tenantModules.ts` and `admin.ts`). The right home is
  either `@modules-fm/tenant/invalidate.ts` or a new
  `packages/orpc/src/cache.ts`. Deferred — mentioned for the
  reviewer. If a third caller appears, that becomes the forcing
  function.

## Verification

### Ran this session (file-level)

- `pnpm typecheck` — 11/11 green.
- `pnpm modules:check-mount-paths` — `✓ mount-paths.ts is up-to-date`.
- `pnpm modules:check-vercel-json` — `✓ vercel.json is up-to-date`.
- `pnpm build` (apps/web, CI placeholder env) — all three
  `/admin/*` routes compile; `/dashboard/*` unchanged.

### Still outstanding (needs local Supabase)

Captured under **PR #20** in
`scratchpads/mvp-surfaces/verification-outstanding.md`. Summary:
admin link appears in the sidebar after seed; status toggles flip
catalog rows; suspend actually 404s the public site; non-admin is
redirected out of `/admin/*`.

## For the next session

Slice D is done. Next concrete work is **slice E — page builder**.
That's the largest remaining slice: installs `@dnd-kit/sortable`,
builds the builder under `/dashboard/pages/[pageId]`, wires debounced
saves via `pageBlocks.*`. Read architecture §6 and `update_01.md`'s
slice table before starting. If the current PR stack (#18 / #19 /
#20) is still open, stack slice E off `mvp-surfaces/update-05-admin-pages`;
otherwise branch off `main`. Update `verification-outstanding.md`
when slice E's PR opens — the outstanding sheet is the standing
record of what local env still needs to cover across all open PRs.
