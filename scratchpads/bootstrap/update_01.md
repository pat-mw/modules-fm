# update_01 — Bootstrap plan

## Goal
Scaffold the modules.fm monorepo from an empty docs-only directory, following
`docs/getting-started.md` section by section. This update captures the plan
before any code lands. Subsequent updates (`update_02`, `update_03`, …) record
what actually happened as each chunk is executed.

## Environment snapshot (section 1 of getting-started)
- Docker: 29.3.1 ✓
- Node: v25.8.1 (doc specs 20.x/22.x — newer, should work)
- pnpm: 10.32.1 (doc specs 9.x — newer; will set `packageManager: "pnpm@10.32.1"` in root package.json)
- Supabase CLI: not installed — install via `brew install supabase/tap/supabase`
- git: 2.50.1 ✓
- Homebrew: 5.1.3 ✓

## Execution plan, update by update

Each bullet is roughly one scratchpad update's worth of work.

1. **update_02 — repo skeleton & prereqs.** Install supabase CLI; init git; write
   root `package.json`, `pnpm-workspace.yaml`, `.gitignore`; create the empty
   `apps/*`, `packages/*`, `tooling/*` directories; run `pnpm install` to
   confirm the workspace is healthy. Cross-references getting-started §§1–2.

2. **update_03 — supabase local stack & env.** `supabase init`, `supabase start`
   (first run pulls images — minutes), capture the local keys from
   `supabase status`, write `.env.local` at the repo root with the fixed local
   constants + `DEV_STUB_VERCEL=true`. Cross-references getting-started §§3–4.

3. **update_04 — tooling configs.** `tooling/typescript-config` (base.json,
   nextjs.json, react-library.json), `tooling/eslint-config` (flat config),
   `tooling/tailwind-config` (Tailwind v4 preset). Nothing consumes these yet,
   but every downstream package will, so they land first.

4. **update_05 — `packages/env`.** Zod-validated env loader, `server.ts` +
   `client.ts` exports. The `optional()` entries for `VERCEL_*` plus
   `DEV_STUB_VERCEL` switch as spec'd in monorepo.md.

5. **update_06 — `packages/db` (core schema).** Drizzle client,
   `drizzle.config.ts`, `schema/core.ts` (profiles, tenants, tenant_members,
   custom_domains, modules, tenant_modules, pages, page_blocks, assets,
   plus enums), `schema/index.ts` barrel (module re-exports added as modules
   land), shared query helpers, `pnpm db:generate` + `pnpm db:migrate` run
   against local Postgres. Studio-verified.

6. **update_07 — `packages/ui`.** `pnpm dlx shadcn@latest init` in monorepo
   mode, add `button input card dialog form label textarea`, install brand +
   blocks directories.

7. **update_08 — `packages/auth`.** Supabase client factories (`/server` +
   `/client` subpaths), session helpers, login/signup/reset forms.

8. **update_09 — `packages/tenant`.** `host.ts` (edge-safe parseHost with the
   five host shapes), `reserved.ts` (reserved subdomains), `resolve.ts`
   (`resolveTenant` with `unstable_cache`), `invalidate.ts`. Dual subpath
   exports: `/host` (edge) and root (DB-backed).

9. **update_10 — `packages/orpc`.** Context builder, procedures
   (`publicProcedure`, `authedProcedure`, `tenantProcedure`,
   `platformAdminProcedure`, `moduleProcedure(slug)`, `publicTenantProcedure`),
   core routers (auth, tenants, members, pages, pageBlocks, tenantModules,
   domains, assets, admin), server handler, client helpers.

10. **update_11 — `apps/web` skeleton.** Next.js 15 App Router app,
    `middleware.ts` importing `@modules-fm/tenant/host`, `(platform)` and
    `s/[host]` route groups, `api/orpc/[[...orpc]]/route.ts`, a placeholder
    landing page + dashboard shell. Confirm `pnpm dev` boots.

11. **update_12 — `packages/module-kit`.** Types + `defineModule`, `defineBlock`,
    `defineMigration`, re-exports of `moduleProcedure` / `publicTenantProcedure`.

12. **update_13 — `packages/modules` + `hero` module.** Package shell, registry,
    routers, schemas, mount-paths (empty at first), then the `hero` block-only
    module end-to-end (manifest, block schema, Render, Editor, entry). Register
    in `MODULE_REGISTRY`. Run `pnpm modules:sync` (sync script is part of this
    update).

13. **update_14 — `packages/domains`.** Real + stub clients, operations,
    reconciler, wired to `DEV_STUB_VERCEL`. ✅ landed in PR #10.

14. **update_15 — seed + end-to-end verification.** (Reordered — was
    update_16. See "Reordering note" below.) Extend `packages/db/src/seed.ts`
    to drive the Supabase Admin API so it creates a real `auth.users` row
    (exercising the `handle_new_user` trigger), attach that user as an
    `owner` member of the demo tenant (so `/dashboard` isn't an empty
    "no tenants" shell), and commit a verification log against the
    getting-started §8 checklist:
    - `http://localhost:3000` → marketing
    - `http://localhost:3000/login` → login form
    - `http://localhost:3000/dashboard` → redirects to login when unauthed;
      signed in as `TEST_USER_EMAIL`, shows the demo tenant
    - `http://demo.localhost:3000` → demo tenant home with hero block
    - `http://demo.localhost:3000/about` → 404

    Retires three carried-forward open questions in one go: (a)
    `handle_new_user` trigger exercise, (b) empty-dashboard state for
    the test user, (c) full §8 sign-off.

15. **update_16 — `packages/email`.** (Reordered — was update_15. Scope
    corrected.) React Email layout + `sendEmail()` for **application-level
    emails only**: module-contributed notifications, platform
    announcements, transactional receipts. **NOT for auth emails** —
    Supabase Auth (GoTrue) owns the signup-confirm / password-reset /
    magic-link / invite pipeline and delivers them directly via the
    `[auth.email.smtp]` config. In local dev, auth emails land at Mailpit
    (port 54324) automatically; no application-package involvement.

    Because `@modules-fm/email` now has no dependency in the core platform
    flows, it can be further deferred until the first module actually
    needs to send an email. The shows module is the likely forcing
    function. Landing it before that is fine but not required.

16. **update_17 — `apps/docs`.** fumadocs app. Deferred until the core works.

17. **links module and shows module.** Sketched in the plan but belong in
    their own scratchpads (`scratchpads/links-module/`,
    `scratchpads/shows-module/`) — not in bootstrap.

### Reordering note (post-update_14)

Verifying the original plan against live Supabase behaviour (see
`scratchpads/bootstrap/update_14.md` final section and
`docs/monorepo.md#modules-fmemail`) revealed that `@modules-fm/email`
has no role in the auth flow — Supabase Auth handles its own emails
directly. That inverted the original `update_15 → update_16` ordering:

- The original sequence was **email first, seed-and-verify second**,
  because seeding a real dev user was assumed to depend on an email
  path being in place to receive the signup confirmation.
- Since local Supabase has `enable_confirmations = false` by default
  and any confirmation email would flow through GoTrue to Mailpit
  without us touching it, the seed can land first.
- Seed-and-verify is also a much stronger bootstrap closer: it retires
  three open questions and produces a committed §8 sign-off.
- The email package can wait until a real consumer (shows module) needs
  it.

Original numbering preserved in scratchpad filenames for continuity —
the **next** update to land is `scratchpads/bootstrap/update_15.md`,
and its content is the seed + verification work, not the email
package.

## Decisions made

- **pnpm 10 instead of 9.** The machine has 10.32.1 installed; using it avoids
  forcing corepack to a different version. `packageManager` field in root
  package.json will reflect the installed version. Lockfile v9 is fine.
- **Node 25 instead of 22.** Same reasoning — use what's installed. If the
  Next.js 15 / Supabase CLI stack has any incompatibility this will surface
  early and we can pin via `.nvmrc`/`engines`.
- **Supabase CLI via Homebrew** (as getting-started §1 suggests).
- **One feature per scratchpad dir after bootstrap.** `links-module` and
  `shows-module` get their own dirs when work starts on them. Bootstrap wraps
  once the hero module round-trip works end-to-end.
- **Deferred: `apps/docs`.** Not on the critical path for getting-started's
  section 8 verification table; land after the main app works.

## Open questions / blockers
- None right now. Will ask before running `supabase start` for the first time
  (image pulls take a few minutes and consume disk).

## State
in progress — next: update_02 (install supabase CLI, scaffold workspace)

## For the next session
Read this update for the overall plan. The 17-update sequence above is the
spine of bootstrap; each chunk should become its own scratchpad update with
the standard format. Execution begins at update_02. Anything surprising
(incompat between Node 25 / pnpm 10 / Next 15 / Supabase CLI, or a missing
doc-level decision) should land as an open question in the update where it
surfaces rather than silently diverging from the plan.
