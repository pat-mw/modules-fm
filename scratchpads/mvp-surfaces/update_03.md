# update_03 — Slice B: /dashboard/modules UI + tenantModules mutations

## Goal

Replace the `/dashboard/modules` empty state with a real module-manager
surface, and implement the `tenantModules.enable` / `.disable` /
`.updateSettings` procedures that are currently `notImplemented` stubs.
After this slice the artist can toggle modules on/off for their tenant
and visit a per-module detail page that will host each module's
`dashboard.Manager` + `dashboard.Settings` as they arrive.

This unblocks enabling `shows` (slice G) — today nothing in the UI can
flip a `tenant_modules` row into existence.

## Entry state

- Branch: `mvp-surfaces/update-03-modules-ui`, off `main` (commit
  `925aecd` — slice A landed).
- Pre-flight green: Supabase up, `pnpm typecheck` 11/11, seed produces
  dev user + demo tenant + `hero` module enabled + one home page.
- `packages/orpc/src/routers/tenantModules.ts`:
  - `list` — real, joins `tenant_modules` + `modules` catalog.
  - `enable`, `disable`, `updateSettings` — all throw `notImplemented`.
- `MODULE_REGISTRY` has one entry (`hero`), block-only, no
  `settingsSchema`, no `dashboard.*`.
- `invalidateTenantByHost(host)` + `invalidateTenantById(id)` already
  exist in `@modules-fm/tenant` and are the standing pattern — used by
  `domains.setPrimary` etc.

## Plan

### Server: `tenantModulesRouter` mutations

File: `packages/orpc/src/routers/tenantModules.ts`.

- **`enable({ moduleSlug })`**
  1. Look up the `modules` catalog row by slug. `notFound` if absent or
     `status !== 'active'` (admin has deprecated/hidden it).
  2. Insert `tenant_modules { tenantId, moduleSlug, settings: {} }`.
     `onConflictDoNothing` — idempotent. No error if already enabled.
  3. Invalidate cache: tenant tag + every host tag that could resolve
     to this tenant (subdomain + every active custom domain row).
     Reuses `listTenantHosts(tenantId)` helper (see below).
  4. Return `{ enabled: true }`.

- **`disable({ moduleSlug })`**
  1. Delete the `tenant_modules` row.
  2. Same invalidation set as `enable`.
  3. Return `{ enabled: false }`. Module-owned data is preserved (soft
     disable per architecture §7).

- **`updateSettings` — intentionally stays stubbed.**

  `@modules-fm/orpc` is not allowed to depend on `@modules-fm/modules`
  (explicit design rule in `router-core.ts` — the two packages stay
  decoupled so module routers can be composed at the app level). That
  means the core router can't call `getModule(slug).settingsSchema`
  to validate input.

  The paths forward are all architectural calls that belong in slice G
  (where `shows` lands with the first real `settingsSchema`):
  1. Validate against the JSON-Schema snapshot in `modules.settings_schema`
     (already populated by `modules:sync`) using a runtime JSON-Schema
     validator. Adds an `ajv`-class dep to `@modules-fm/orpc`.
  2. Move settings-update into each module's own `orpcRouter.updateSettings`,
     so validation sits next to the Zod schema (no cross-boundary
     reach). Means shifting the contract out of `tenantModules`.
  3. Inject a registry accessor via the oRPC context at app-level
     handler construction.

  Picking one of these inside slice B — a UI slice — would be
  inventing architecture. The stub stays, with a sharper error message
  pointing at this tradeoff. Hero has no `settingsSchema` and no
  in-tree caller exercises this procedure today, so stubbing is a
  finished seam, not a half-wired feature.

- **`listTenantHosts(tenantId)` helper** (module-local — lives in
  `tenantModules.ts`, not the tenant package, because custom-domain
  fetching is already localized here). Returns the subdomain canonical
  (`${slug}.${NEXT_PUBLIC_ROOT_DOMAIN}`) plus every `customDomains.domain`
  row where `status='active'`. Used by enable/disable.

### Apps/web: `/dashboard/modules` list

File: `apps/web/app/(platform)/dashboard/modules/page.tsx`.

- Delete the empty-state placeholder.
- Server-load two things in parallel: `tenants.listMine` (for
  `x-tenant-id`) and then `tenantModules.list()` once scoped.
- Iterate `MODULE_REGISTRY` (one render per registered code module) and
  left-join the `list` result by slug to decide enabled state.
- Each row shows:
  - Module name + description (from manifest)
  - Category pill, version badge
  - Capability badges derived from `manifest.capabilities`:
    `Blocks · Routes · Server · Settings`
  - Enable/Disable button — client action via a tiny `_actions.ts`
    file (same pattern as domains). On success, `revalidatePath` the
    current route so the list re-reads.
  - "Manage" link into `/dashboard/modules/[slug]` (shown only if
    enabled — no point visiting the detail page for a disabled
    module).

File: `apps/web/app/(platform)/dashboard/modules/_actions.ts` (new).

- `'use server'`. Mirrors the domains `_actions.ts` shape:
  `buildTenantHeaders()` → `tenants.listMine[0]` → `x-tenant-id`.
- Exports `enableModule(slug)`, `disableModule(slug)`,
  `updateModuleSettings(slug, settings)` — each a one-line wrapper
  around the caller, ending with `revalidatePath` on
  `/dashboard/modules` (and `/dashboard/modules/[slug]` for settings).

### Apps/web: `/dashboard/modules/[moduleSlug]` detail

File: `apps/web/app/(platform)/dashboard/modules/[moduleSlug]/page.tsx`.

- Params: `{ moduleSlug }`. Resolve tenant first; scope the caller.
- `getModule(slug)` — if the registry doesn't have it, call
  `notFound()`. This handles stale URLs post-module-deletion.
- Check `tenantModules.list()` for the row. If the module isn't
  enabled for the tenant, render a small "this module isn't enabled"
  card with an Enable button (reuses `enableModule` action).
- If enabled:
  - Page header: module name + description + capability badges.
  - If `module.dashboard?.Manager` exists, render it. Otherwise a
    note: "This module doesn't ship a manager UI — its blocks appear
    in the page builder."
  - If `module.dashboard?.Settings` exists, render it. Otherwise
    omit that section (don't show "no settings" noise for every
    block-only module).
  - "Disable module" button at the bottom — wraps `disableModule`.

Block-only `hero`'s detail page will therefore be a read-only summary
with Enable/Disable and nothing else. That's correct — per today's
conversation, hero's editable fields (headline/subtitle/align) are
block-instance config exercised by Slice E's page builder, not
module-level settings.

### Apps/web: dashboard nav

No changes. Slice A already wired `/dashboard/modules` into the
sidebar; the detail route is a child of it so the Modules nav entry
stays highlighted on `/dashboard/modules/[slug]` via the `startsWith`
rule in `sidebar-nav.tsx`.

### No new UI primitives

Everything composes existing `@modules-fm/ui` pieces (`button`, plain
Tailwind for badges/cards). Skip shadcn `switch` — a plain `<form>` +
`<button>` is enough for a server-action toggle and avoids the
Tailwind-v4 registry friction. Revisit if we grow multi-control
settings forms.

## Verification

1. `pnpm typecheck` — 11/11 green.
2. `pnpm dev` + preview:
   - `/dashboard/modules` lists `hero` with "Enabled" state (seed
     pre-enables it).
   - Click Disable → row flips to "Enabled off", `/demo.localhost:3000`
     stops rendering the hero block (it's now filtered by the
     `enabled.has(b.moduleSlug)` guard in the tenant-site renderer).
     Re-enable → the block reappears.
   - Visit `/dashboard/modules/hero` both enabled and disabled —
     enabled shows the "no manager UI for block-only modules" note;
     disabled shows the Enable prompt.
3. Regression: `/dashboard/domains` still works (same tenant scoping,
   no shared files changed).

## Decisions made

- **Implement `enable` + `disable` now, defer `updateSettings`.** The
  design rule against `orpc → modules` (documented in `router-core.ts`)
  means any validating implementation requires an architectural call
  that's too big to hide inside a UI slice. Updated mid-plan from
  "implement all three" once the constraint surfaced. Slice G forces
  the decision with a real settings-bearing module.
- **Soft disable — delete the `tenant_modules` row, retain module
  tables.** Matches architecture §7. `onUninstall(tenantId)` hook
  cleanup is a later/admin-driven flow.
- **Idempotent enable** via `onConflictDoNothing`. The UI could
  double-submit (form re-render race, double-click); treat it as a
  user-affordance bug fix rather than an error case.
- **Host-tag invalidation includes active custom domains**, not just
  the subdomain. The architecture's invalidation table lists "all host
  tags" — today that's the subdomain + any `customDomains.status =
  'active'` rows.
- **Detail route is a child of `/dashboard/modules`**, not a sibling
  that introduces a new nav entry. Keeps the sidebar finite.
- **Capability badges derived from `manifest.capabilities`**, not
  from the DB `modules` row. The catalog is code-backed (per
  architecture §6) and the code source is authoritative; DB rows are
  caches written by `pnpm modules:sync`. Slice C lands that script.

## Open questions / blockers

- None. The `modules` catalog row that `tenantModules.module_slug`
  FKs into is maintained by `pnpm modules:sync` (scripts/sync.ts
  already exists — slice C rebuilds it, but the current script does
  the catalog upsert today). Seed reads from it but doesn't insert,
  so the `hero` row is guaranteed to exist by the time the seed runs.

## What changed

- `packages/orpc/src/routers/tenantModules.ts` — implemented
  `enable({ moduleSlug })` (catalog-row guard + idempotent upsert +
  cache bust) and `disable({ moduleSlug })` (hard-delete + cache
  bust). Added `listTenantHosts(tenant)` + `bustTenantCaches(tenant)`
  helpers that enumerate every host the tenant is reachable on
  (subdomain + active custom domains) and call
  `invalidateTenantByHost` for each + `invalidateTenantById`. Kept
  `updateSettings` as a `notImplemented` stub with a sharper message
  + scratchpad pointer.
- `apps/web/app/(platform)/dashboard/modules/page.tsx` — replaced the
  empty state with the real list: iterates `MODULE_REGISTRY`, joins
  against `tenantModules.list()` to get enabled state, renders one
  row per module with name + version + category + description +
  capability badges + an Enable/Disable form-button + "Manage" link
  when enabled.
- `apps/web/app/(platform)/dashboard/modules/_actions.ts` (new) —
  server-action wrappers for `enableModule` / `disableModule`,
  building an `x-tenant-id`-scoped oRPC caller exactly like
  `domains/_actions.ts` does.
- `apps/web/app/(platform)/dashboard/modules/_components/capability-badges.tsx`
  (new) — small pill row derived from `manifest.capabilities`. Shared
  between the list page and the detail page.
- `apps/web/app/(platform)/dashboard/modules/[moduleSlug]/page.tsx`
  (new) — per-module detail route. Resolves via `getModule(slug)`
  (`notFound()` if unknown), shows the header + enabled/disabled
  state, renders `dashboard.Manager` + `dashboard.Settings` if the
  module ships them, else a "no manager UI" note. Always ends with a
  Disable card when enabled.
- `apps/web/app/s/[host]/[[...slug]]/page.tsx` — added the
  `tenant.enabledModules.includes(block.moduleSlug)` guard in the
  block render loop. Without it, disabling a module doesn't hide its
  blocks on the public site — architecture §6 calls for this check;
  it was simply missing from the bootstrap's renderer.

## Follow-up fix (same PR)

Landed after runtime verification surfaced a UX crash: attempting to
**Enable** a module whose catalog row was flipped to `deprecated` /
`hidden` (via `/admin/modules` in slice D) threw `BAD_REQUEST` from
the `tenantModules.enable` guard, which bubbled up to Next's default
500 page and lost navigation state. Fix is defence-in-depth across
two layers:

- `packages/orpc/src/routers/tenantModules.ts` — new `catalog`
  procedure returns `{ slug, status, version }` for every catalog
  row. Tenant-scoped (reuses `tenantProcedure`) for no good reason
  other than matching siblings; the actual read is global. The list
  and detail pages use it so the Enable affordance is never shown
  when the backend would refuse.
- `apps/web/app/(platform)/dashboard/modules/page.tsx` — fetches
  `tenantModules.catalog()` alongside `list()`, maps slug → status.
  Row rendering now branches: enabled → Disable + Manage; not
  enabled + `active` → Enable; not enabled + `deprecated` →
  "Deprecated · unavailable" badge (no button); not enabled +
  `hidden` → row is hidden entirely.
- `apps/web/app/(platform)/dashboard/modules/[moduleSlug]/page.tsx`
  — same catalog fetch; when not enabled, branches on status.
  `active` keeps the Enable form; `deprecated`/`hidden`/missing each
  show a distinct sentence explaining *why* enablement isn't
  available.
- `apps/web/app/error.tsx` (new) — root error boundary. Backstop
  for any runtime error anywhere in the app tree — renders a
  recoverable card with the thrown `error.message` (stripped to a
  generic string in prod where Next redacts it) plus Try again /
  Go back. Without this, any future unexpected throw during an RSC
  render or server action would flip users to a blank 500 page.
- `apps/web/app/(platform)/dashboard/modules/error.tsx` (new) —
  segment-level error boundary. Preserves the dashboard sidebar
  chrome, links "Back to modules". Next picks the closest ancestor
  boundary, so this takes precedence inside `/dashboard/modules/*`
  while the root `error.tsx` covers everything else.

Why the user-first guard *and* the error boundary: the gated
button means the deprecated/hidden path is unreachable in normal
UI flow, but a stale page, a curl'd mutation, or a concurrent
admin flip can still race into a BAD_REQUEST — the boundary keeps
that from crashing the page.

## Decisions made

(Kept from the plan.)

- **Implement `enable` + `disable` now; defer `updateSettings`.** See
  plan for the `orpc→modules` dep-boundary rationale. Slice G forces
  the architectural call.
- **Source of truth for "which modules exist" is code, not DB.** The
  list iterates `MODULE_REGISTRY`; the DB catalog is a downstream
  cache.
- **Idempotent enable** via `onConflictDoNothing`. Treat double-submit
  as a UI affordance bug to absorb, not an error.
- **Capability badges from manifest**, not from the DB `modules` row.
- **Detail route is a nested child of `/dashboard/modules`.** Keeps
  the sidebar finite; active-nav still highlights Modules because
  `sidebar-nav.tsx`'s `startsWith` rule already handles children.

New during implementation:

- **Added the enabledModules guard to the tenant renderer.** Not in
  the original plan — discovered during verification that disable had
  no effect on the public site because the renderer was skipping the
  architecture-spec check. Fixing it was the only way to verify slice
  B's claim that "disable hides the block," so it ships with slice B.

## Verification

- `pnpm typecheck` — 11/11 green.
- `pnpm dev` + preview + seeded login:
  - `/dashboard/modules` lists one `hero` row (Enabled) with
    Disable button + Manage link.
  - Click Disable → row flips to "Enable"; Manage link hides.
  - `curl demo.localhost:3000/` → no `<h1>` (hero block gone).
  - Click Enable → row flips back; `curl` → `<h1>Hello from the
    demo artist</h1>` renders again.
  - `/dashboard/modules/hero` (enabled) shows H1 "Hero", "No manager
    UI" card, "Disable this module" card. Modules still highlighted
    in sidebar.
  - Disable from detail → card flips to "This module isn't enabled
    for your tenant yet." + Enable button. Enable → back to the
    normal enabled detail view.

## Open questions / blockers

- None.

## State

complete — slice B landed.

## For the next session

Slice B is done. Next concrete work per `update_01.md`'s slice table
is **slice C: `pnpm modules:sync`**. The script already exists at
`packages/modules/scripts/sync.ts` (it's what keeps the `modules`
catalog row for `hero` populated — the seed depends on it); slice C's
job is to make sure it regenerates `mount-paths.ts` with the exact
shape the CI drift check in `bootstrap/update_15b` polices, and that
it regenerates `vercel.json` cron entries (empty for MVP — none of
hero/links/shows declare cron). Since the script already exists,
verify what it produces today against the CI check before writing
code — the work may be "confirm lockstep + add cron regeneration" not
"build from scratch." Branch off `main` once slice B merges. If
parent PR hasn't merged yet, stack off `mvp-surfaces/update-03-modules-ui`.
