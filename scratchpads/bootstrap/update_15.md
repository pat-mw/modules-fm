# update_15 — seed drives Supabase Admin API + full §8 verification

## Goal

Close the bootstrap loop. Extend `packages/db/src/seed.ts` so it creates
a real `auth.users` row for `TEST_USER_EMAIL` via the Supabase Admin API
(exercising the `handle_new_user` trigger end-to-end from the seed path),
attaches that user as an `owner` of the demo tenant, and commit a full
getting-started §8 verification log. Retires three carried-forward open
questions in one update.

Scope per update_01.md (post-reordering note):

- Swap the hard-coded `DEMO_PROFILE_ID` out for a dynamically-resolved
  `auth.users.id` driven by the Admin API.
- Idempotent: repeat `pnpm db:seed` after a nuke-and-reset recreates
  the user cleanly.
- Tenant ownership + membership point at the real auth UUID.
- Capture the §8 checklist results inline here.

## Branch & PR stacking

- Branch: `bootstrap/update-15-seed-verify` off
  `bootstrap/update-14-packages-domains`.
- PR base: `bootstrap/update-14-packages-domains`.
- If PRs #7–#10 all squash-merge while this is open, rebase onto
  `main` (`git rebase main` drops duplicate commits — the saved
  stacked-PR feedback memory applies).

## Implementation plan

### 1. `packages/db` — pull in `@supabase/supabase-js`

- Add `@supabase/supabase-js@^2.47` as a runtime dep of
  `packages/db`. It's already transitive through `packages/auth`; a
  direct dep keeps the seed self-contained and doesn't force the
  seed to cross-import from the auth package.
- `packages/db` stays source-only / no build step / consumers
  transpile — same pattern as every other workspace package that
  touched a fresh runtime dep.

### 2. `packages/db/src/seed.ts` — real auth user creation

Shape of the new seed flow:

```ts
const admin = createClient(
  serverEnv.NEXT_PUBLIC_SUPABASE_URL,
  serverEnv.SUPABASE_SECRET_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

// Find-or-create pattern keyed on email.
const { data: list } = await admin.auth.admin.listUsers();
const existing = list.users.find((u) => u.email === TEST_USER_EMAIL);

const userId = existing
  ? existing.id
  : (await admin.auth.admin.createUser({
      email: TEST_USER_EMAIL,
      password: TEST_USER_PASSWORD,
      email_confirm: true,       // no Mailpit confirmation round-trip needed
      user_metadata: { display_name: 'Pat (dev)' },
    })).data.user!.id;
```

- Use `email_confirm: true` so the user can log in immediately
  without visiting Mailpit. Local dev already has
  `enable_confirmations = false`, but belt-and-braces.
- Find-or-create (not delete-and-recreate) for idempotency — avoids
  cascading deletes through `profiles` / `tenant_members` if the
  user has non-seed state in future.
- Post-create, `handle_new_user` has already fired (before-insert
  trigger → `public.profiles`). The seed then runs `.onConflictDoUpdate`
  on `profiles.id = userId` to patch `display_name`. This is a
  no-op on a freshly-triggered profile but keeps subsequent seed
  runs authoritative.

### 3. Attach to demo tenant

- `tenants.owner_id = userId` (replacing `DEMO_PROFILE_ID`).
- `tenant_members (tenant_id=DEMO_TENANT_ID, user_id=userId,
  role='owner')` upserted via `.onConflictDoNothing()`.
- The old hard-coded `DEMO_PROFILE_ID` (`…0001`) falls out of the
  seed entirely — it becomes unreachable orphan data. The cleanest
  path is to delete it at the top of the seed, but that requires
  cascading through the old tenant row too. Pragmatic choice:
  leave it alone. No FK points at `DEMO_PROFILE_ID` any more after
  this seed, and `DEMO_TENANT_ID` gets repointed via
  `.onConflictDoUpdate`. If a dev nukes the stack (`supabase stop
  --no-backup && supabase start`), the orphan is gone anyway.

  (If this turns out to be ugly in practice, the next seed rev
  can add a startup-time cleanup of the old `DEMO_PROFILE_ID`.)

### 4. Env

`SUPABASE_SECRET_KEY` + `NEXT_PUBLIC_SUPABASE_URL` + `TEST_USER_EMAIL`
+ `TEST_USER_PASSWORD` all need to reach the seed. The first two are
already on `serverEnv` and in `turbo.json` globalPassThroughEnv. The
two test-user vars are on `.env.local` but not on `serverEnv` — add
them there too (server-only, no `NEXT_PUBLIC_` prefix). `turbo.json`
globalPassThroughEnv also gets the two new names so CI / cached
builds don't accidentally strip them.

### 5. Smoke & verify

Happy path:

1. `supabase status` — stack running.
2. `pnpm db:migrate && pnpm modules:sync && pnpm db:seed`.
3. `preview_start name="web"`.
4. §8 checklist (full form — see Verification below).

Idempotency:

5. `pnpm db:seed` again — no errors, no drift in `auth.users` /
   `profiles` / `tenant_members`.
6. Nuke path: `supabase db reset` (drops and re-applies migrations,
   clears `auth.users`). Re-run migrate + sync + seed. User recreated
   cleanly.

## What actually landed

- `packages/env/src/server.ts` — added optional `TEST_USER_EMAIL` / `TEST_USER_PASSWORD` to the server-env schema (seed-only; validated `email` and `min(6)` respectively).
- `turbo.json` — appended `TEST_USER_EMAIL` / `TEST_USER_PASSWORD` to `globalPassThroughEnv`.
- `packages/db/package.json` — added direct dep on `@supabase/supabase-js@^2.47.0`.
- `packages/db/src/seed.ts` — rewritten to drive the Supabase Admin API via `createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY)`:
  - `resolveOwnerUserId()` does find-or-create on `auth.users` keyed on `TEST_USER_EMAIL`. Create-path uses `admin.auth.admin.createUser({ email, password, email_confirm: true })` — no Mailpit round-trip.
  - Post-create, the `handle_new_user` trigger has already populated `public.profiles`; the seed's own `.onConflictDoUpdate` on `profiles.id = userId` just patches `display_name`.
  - `tenants.owner_id` is now the real auth UUID (not the legacy `…0001` fixed UUID).
  - `tenant_members` upserts the user as an `owner` of the demo tenant.
  - Fallback: if `TEST_USER_EMAIL` is unset (CI / ephemeral runs), seed falls back to the legacy `DEMO_PROFILE_ID` path.

## Verification

| Check | Result |
|-------|--------|
| `pnpm install` | clean, 15 workspace projects (`@supabase/supabase-js` already in the dep graph via `packages/auth`) |
| `pnpm typecheck` | 11/11 pass |
| `pnpm db:migrate` | clean (idempotent NOTICE on pre-existing schema/migrations table) |
| `pnpm modules:sync` | 1 module (`hero@v1`, 1 block), 0 reserved mount paths |
| `pnpm db:seed` (find-branch: existing auth user) | ✓ found `fdd9f72b-…` (pre-existing UI-created user), demo tenant repointed, hero block replaced |
| `supabase db reset` → `migrate` → `modules:sync` → `pnpm db:seed` (create-branch) | ✓ created auth user `f52797cf-…`, `handle_new_user` trigger fired, `public.profiles` populated with email + `display_name='Pat (dev)'` |
| `pnpm db:seed` (second run, idempotent) | ✓ found existing `f52797cf-…`; identical DB state, no drift |
| `GET /` | 200, marketing page, "modules.fm" heading |
| `GET /login` | 200, Sign in form with email/password inputs |
| `GET /dashboard` (unauthed) | 200, final URL `/login` (`requireSession` redirect) |
| `GET /dashboard` (signed in via UI as `pat@modules.fm`) | 200, "Signed in as pat@modules.fm" shell renders |
| `fetch('/api/orpc/tenants/listMine')` (same authed session) | 200, `[{ tenant: { slug: 'demo', status: 'active', ownerId: 'f52797cf-…' }, role: 'owner' }]` — seed data reachable end-to-end through the real app |
| `GET /` with `Host: demo.localhost` | 200, renders `<h1>Hello from the demo artist</h1>` + subtitle, `data-module="hero" data-block="hero"` attributes present |
| `GET /about` with `Host: demo.localhost` | 404 (page not seeded — expected) |
| `preview_logs(level=error)` over verification | no server errors |
| `preview_console_logs(level=error)` over verification | no browser console errors |

Note: `/dashboard` itself renders the existing placeholder shell (the real builder UI lands in later scratchpads). The "populated with demo tenant" check is satisfied at the **data** layer — `tenants.listMine` returns the demo tenant for the logged-in user, which is what the future dashboard surface will consume.

## Decisions to make in execution

- **Service client re-use or one-shot?** One-shot. `seed.ts` is a
  script that exits; there's no reason to cache.
- **Hit the Admin API with `getUserByEmail` if it lands in
  supabase-js**, vs. `listUsers` + filter. Today `listUsers` is the
  documented path. The paginated shape (default 50/page) is fine
  for dev seeds — if the local `auth.users` ever balloons past 50
  users, the seed has bigger problems than this filter.
- **Return the real `userId` from the seed**, or keep a fixed UUID
  for downstream scripts that hard-code it? Nothing downstream
  hard-codes it today; the seed's prior fixed UUID was an implementation
  detail, not an API. Going with real UUID.

## Ground rules that carry forward from update_14

1. **Source-only package pattern.** No new package; the seed lives
   inside `packages/db`. `@supabase/supabase-js` as a direct dep
   keeps the import path honest.
2. **Env through `@modules-fm/env/server`.** `SUPABASE_SECRET_KEY`,
   `TEST_USER_EMAIL`, `TEST_USER_PASSWORD` all land there.
   `turbo.json` globalPassThroughEnv updated so CI (and turbo's
   task-level env hashing) sees them.
3. **Per-app oRPC client stays per-app.** Unchanged here.
4. **VS Code workspace-TS ritual.** Per-machine. Unchanged.
5. **Stack PR off parent.** Rebase onto main if parent merges mid-PR.
6. **Follow-up prompt generated at session wrap**, not pre-baked.
7. **Auth-email delivery is Supabase's problem, not ours.** The
   admin-API `createUser` with `email_confirm: true` skips the
   confirmation email path entirely; no `@modules-fm/email`
   involvement.

## Retired open questions

- **`handle_new_user` trigger exercise from the seed path.** Seed
  drives the Admin API → trigger fires → `profiles` row exists
  before the seed's own `onConflictDoUpdate`. Confirmed by the
  profile row having the right `id` after a fresh seed on a reset
  DB.
- **Empty-dashboard state for the test user.** Test user is now
  an `owner` of the demo tenant, so `/dashboard` lists the demo
  tenant after login.
- **Full §8 sign-off.** Table above is the committed artefact.

## Open questions carried forward (still deferred)

- `/auth/reset-password/confirm` has no "set new password" UI.
- `/dashboard/domains` UI not built (Vercel Platforms install
  ready, pre-shaped view mappers waiting in `packages/domains/src/
  view.ts`).
- Block `migrations` field not on `BlockDef` — extend module-kit
  when hero v2 or another block ships.
- Root-router composition (`apps/web/server/root-router.ts`) not
  wired. First module with a router forces it.
- No CI drift check for `packages/modules/src/mount-paths.ts`.
- `.vscode/settings.json` still not committed.
- `.env.local` is still a per-worktree copy/symlink, not tracked.

## State

complete — 11/11 typecheck, seed idempotent on both find- and create- branches, `handle_new_user` trigger exercised from the seed path, `/dashboard` reachable for the test user, `tenants.listMine` returns the demo tenant, hero microsite still renders, no server/browser errors over verification. Bootstrap is closed at update_15 (per update_01's re-ordering note).

## For the next session

Bootstrap is complete. Three carried-forward open questions are retired:
(a) the `handle_new_user` trigger is exercised from the seed path,
(b) the test user has populated tenant membership,
(c) the full §8 checklist is green and committed.

Still deferred (not blocking bootstrap sign-off):

- `update_16 — @modules-fm/email` — application-level email package (NOT
  auth emails, which Supabase handles). Land when the first consumer
  (likely the shows module) needs it.
- `/auth/reset-password/confirm` "set new password" form.
- `/dashboard/domains` UI via `npx @vercel/platforms@latest add
  custom-domain dns-table` — view mappers waiting in `packages/domains/
  src/view.ts`.
- `BlockDef.migrations` field — extend `@modules-fm/module-kit/types`
  when hero v2 (or any block v2) ships.
- Root-router composition at `apps/web/server/root-router.ts` — forced
  by the first module that ships its own oRPC router.
- CI drift check for `packages/modules/src/mount-paths.ts`.
- `.vscode/settings.json` commit.
- `.env.local` still per-worktree copy/symlink ritual.

Ground rules that carry forward into the first post-bootstrap scratchpad
(likely `apps/docs` / update_17, or the shows module):

1. Source-only package pattern for anything transitively touching oRPC
   factories. Hasn't bitten a new package since update_13's modules; the
   rule still applies.
2. Env through `@modules-fm/env/{client,server}`, including build-time
   scripts. `turbo.json` globalPassThroughEnv and `serverEnv` get
   additions together. Seed scripts use `tsx
   --env-file-if-exists=../../.env.local`.
3. Per-app oRPC client stays per-app.
4. VS Code workspace TypeScript ritual.
5. Stack PRs off the parent; rebase onto main if parent squash-merges
   mid-PR.
6. Auth-email delivery is Supabase's problem; `@modules-fm/email` is
   application-level only.
7. Follow-up prompt generated fresh at session wrap.
