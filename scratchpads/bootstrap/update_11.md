# update_11 — `apps/web` skeleton (Next.js App Router, middleware, oRPC, auth wiring)

## Goal

Stand up the real platform app. Until now every package has been verified
through `apps/ui-smoke`; this update ships `apps/web` — the Next.js 15 App
Router deployment that will serve the marketing site, artist dashboard,
platform admin, and every tenant microsite from a single process.

## What changed

### `apps/web` — new package

- `apps/web/package.json` — `@modules-fm/web`. Direct deps on every workspace
  package the app reads (`auth`, `db`, `env`, `orpc`, `tenant`, `ui`), plus
  `@orpc/{client,server,tanstack-query}` so types resolve in the app's own
  node_modules tree (per update_10's IDE inference fix). `predev` symlinks
  `.env.local` from repo root, mirroring `apps/ui-smoke`.
- `apps/web/tsconfig.json` — extends `@modules-fm/typescript-config/nextjs.json`.
- `apps/web/next.config.ts` — `transpilePackages` for all six workspace
  imports (Turbopack rejects raw TS from workspace packages otherwise).
- `apps/web/postcss.config.mjs`, `next-env.d.ts` — standard.
- `apps/web/app/globals.css` — imports `@modules-fm/ui/styles/globals.css`,
  with `@source` lines pointing Tailwind v4 at `packages/ui/src` and
  `packages/auth/src` so the auth-form classes get scanned.
- `apps/web/app/layout.tsx`, `app/providers.tsx` — root shell + TanStack
  Query provider (matches ui-smoke verbatim).
- `apps/web/app/orpc.ts` — canonical per-app oRPC client, copied from
  `apps/ui-smoke/app/orpc.ts` and adapted for port 3000.
- `apps/web/app/api/orpc/[[...orpc]]/route.ts` — re-exports
  `handleRequest` from `@modules-fm/orpc/server` as GET/POST/HEAD.

### Middleware — host parsing + Supabase cookie refresh

- `apps/web/middleware.ts` — three-step pipeline:
  1. `parseHost` (edge-safe) classifies the Host header.
  2. Tenant hosts: redirect platform-only paths to `/` on the same host
     (Vercel platforms pattern) and rewrite all other paths to
     `/s/<host><path>`.
  3. Root hosts: refresh Supabase auth cookies via `@supabase/ssr`'s
     `updateSession` pattern.
- Matcher excludes `_next/`, `_vercel`, files with extensions, **and
  `api/`** so oRPC + module webhooks always reach their handlers.
- All env reads go through `@modules-fm/env/client` (the shared validator)
  rather than `process.env` — keeps the app aligned with the rest of the
  workspace and gives middleware the same typed env shape as RSCs and
  server actions.

### `(platform)` route group

- `(platform)/layout.tsx` — mounts `<AuthProvider>`. Tenant microsites
  deliberately don't get it.
- `(platform)/page.tsx` — marketing landing with shadcn buttons linking
  to `/login` and `/signup`.
- `(platform)/(auth)/{layout,login,signup,reset-password}/page.tsx` —
  centred auth shell + the three forms from `@modules-fm/auth/components`.
  Login wraps `<LoginForm>` in `<Suspense>` because it reads
  `useSearchParams('redirectTo')` (forces dynamic rendering otherwise).
- `(platform)/dashboard/{layout,page}.tsx` — `requireSession()` gate +
  placeholder home with sign-out form.
- `(platform)/admin/{layout,page}.tsx` — `requireUser()` + DB lookup of
  `profiles.is_platform_admin`; non-admins redirect to `/dashboard`.
- `(platform)/auth/callback/route.ts` — exchanges `?code=` from a
  Supabase confirmation email for a session, redirects to `?next=`.
- `(platform)/auth/reset-password/confirm/route.ts` — same exchange for
  password-reset emails, redirects to `/dashboard?passwordReset=1`.

### `s/[host]` route group

- `s/[host]/layout.tsx` — passthrough (no AuthProvider).
- `s/[host]/[[...slug]]/page.tsx` — calls `resolveTenant(decodeURIComponent(host))`,
  `notFound()` if missing, otherwise renders a placeholder with the
  tenant name and the resolved page slug. Real builder rendering arrives
  with the hero module.
- `s/[host]/not-found.tsx` — neutral "no artist site bound to this
  address" page.

### `packages/db` — `handle_new_user` trigger

- `packages/db/drizzle/0001_handle_new_user.sql` — `CREATE OR REPLACE
  FUNCTION public.handle_new_user()` (SECURITY DEFINER, `search_path = public`)
  + trigger `on_auth_user_created AFTER INSERT ON auth.users`. Bridges
  Supabase Auth into `public.profiles` so the first real signup
  populates the application profile row.
- `packages/db/drizzle/meta/_journal.json` — appended `0001` entry.
- `packages/db/drizzle/meta/0001_snapshot.json` — copy of `0000_snapshot`
  with new `id` and `prevId` chained correctly. The migration touches
  `auth.users` (external schema) and a `public` function, so the
  Drizzle-tracked schema is unchanged from `0000`.
- Applied via `pnpm db:migrate`. Verified: `pg_trigger` lists
  `on_auth_user_created` on `auth.users`, `pg_proc` lists
  `public.handle_new_user()`.

### `packages/tenant` — loopback fix

- `packages/tenant/src/host.ts` — `parseHost` now treats `127.0.0.1`,
  `::1`, and `[::1]` as `{ kind: 'root' }`. Without this, hitting the
  dev server directly at `127.0.0.1:3000` (e.g. via curl bypassing
  `/etc/hosts`) gets parsed as a custom-domain tenant, and every
  platform path triggers the bounce → infinite redirect loop.

### Docs

- `docs/architecture.md` §4 — middleware snippet now redirects platform
  paths on tenant hosts to `/` on the **same** host (Vercel platforms
  pattern) instead of bouncing to `NEXT_PUBLIC_APP_URL`. Original spec
  was aspirational; the actual pattern matches what the Vercel
  reference does, and the rationale is documented inline.

### Tooling

- `.claude/launch.json` — added a `web` entry on port 3000 alongside
  `ui-smoke` so `preview_start name="web"` works in future sessions.

## Verification

| Check | Result |
|-------|--------|
| `pnpm install` | clean, 12 workspace projects |
| `pnpm typecheck` | 8/8 pass |
| `pnpm build` | 2/2 pass; apps/web routes prerendered correctly |
| `pnpm dev` boot | Ready in 1.6 s |
| `GET /` | 200, marketing renders with sign-in / get-started buttons |
| `GET /login` | 200, LoginForm renders inside Suspense |
| `GET /signup` | 200, SignupForm renders |
| `GET /reset-password` | 200 |
| `GET /dashboard` (unauthed) | 200 final URL `/login` (requireSession redirect) |
| `GET /admin` (unauthed) | 200 final URL `/login` (requireUser redirect) |
| `GET /` with `Host: demo.localhost` | 404 (no tenant seeded — expected; not-found.tsx renders "No artist site is bound to this address") |
| `GET /dashboard` with `Host: demo.localhost` | 307 → `/` on same host (no infinite loop) |
| `POST /api/orpc/health/ping` | 200 `{"json":{"ok":true}}` (oRPC handler mounted) |
| `psql \df public.handle_new_user` | function present |
| `psql pg_trigger` | `on_auth_user_created` on `auth.users` present |

## Decisions made

- **Per-app oRPC client copied from ui-smoke.** Update_10's follow-up
  established that `app/orpc.ts` lives in each app, not in a shared
  package. Done. `@modules-fm/orpc` owns the router type and handler;
  apps own their client instance.
- **All env reads go through `@modules-fm/env/client`.** Initial draft
  used `process.env` directly in middleware, with the rationale that
  middleware "just needs three strings". User pushed back: the project
  has a stated env-package grain and bypassing it for premature
  optimization violates the architecture. Refactored to import
  `clientEnv` everywhere — same shape as RSCs, no node-types
  requirement for middleware, single source of truth.
- **Tenant→platform-path bouncing redirects to `/` on the same host,
  NOT to `NEXT_PUBLIC_APP_URL`.** Discovered the hard way that
  `NextResponse.redirect(new URL('/dashboard', NEXT_PUBLIC_APP_URL))`
  produces a relative `Location: /dashboard` in dev because Next's
  response layer compares the redirect target's origin against
  `req.nextUrl.origin` (which canonicalises to `NEXT_PUBLIC_APP_URL`,
  not the actual `Host` header) and strips matching origins to a
  relative path. A relative path sent back to a tenant host
  (`demo.localhost`) re-resolves against the tenant origin and
  produces an infinite redirect loop — even setting an explicit
  absolute `Location` header gets stripped the same way. Confirmed
  by reading `vercel/platforms/middleware.ts`: the reference
  implementation uses `new URL('/', request.url)` (same host,
  redirect to home), which sidesteps the issue. Matched their
  pattern. Architecture spec §4 updated accordingly.
- **127.0.0.1 / ::1 added as root hosts in `parseHost`.** Symptom
  surfaced during curl-driven verification (curl preserves the
  Host header and uses 127.0.0.1 by default). The fix lives in
  the tenant package because it's a property of the host parser,
  not the middleware caller.
- **Login page wraps `LoginForm` in Suspense.** `useSearchParams`
  forces bail-out from static prerender unless wrapped — Next 15
  requirement. Suspense is the documented fix; the dynamic-export
  alternative would also work but loses the static shell benefit.
- **Admin layout reads `profiles.is_platform_admin` directly** via
  Drizzle in the layout RSC. Could've gone through the
  `auth.whoami` oRPC procedure, but the layout already has `db`
  available and avoiding the round-trip to the API route keeps the
  gate fast. The `auth.whoami` path is still useful for client
  components / non-Next consumers.
- **`s/[host]` route deliberately does NOT pre-fan-out to `(modules)`
  / `(builder)` subgroups.** Those land with the modules. This
  keeps update_11 reviewable.
- **Adopted Vercel platforms pattern over architecture spec.** The
  architecture spec was written before testing the actual dev-server
  behaviour. The reference implementation is the source of truth for
  Next + multi-tenant routing; following it (including the doc
  update) avoids re-litigating the same decision later.

## Open questions / blockers

- **End-to-end signup not exercised.** The auth pages render and the
  forms post, but no real signup has been done against local
  Supabase yet. The `handle_new_user` trigger is wired and verified
  to exist, but the first actual `auth.users` insert is the proof —
  that comes with seed (update_16) or manual end-to-end testing.
- **`/auth/reset-password/confirm` lacks a "set new password" UI.**
  Currently lands on `/dashboard?passwordReset=1`. The actual
  password-update form is a follow-up; documented in the file's
  comment.
- **Dashboard / admin chrome is bare.** Only enough to prove the
  auth gates work. Real surfaces (page builder, modules manager,
  domains, theme, settings) ship with their own work.
- **Tenant 404 cosmetics.** `notFound()` from inside `[[...slug]]`
  triggers the route's `not-found.tsx`. Works; could be prettier
  later.
- **`.env.local` symlink is macOS/Linux-only** (carried over from
  ui-smoke). Not blocking until a Windows contributor.
- **Middleware logs are noisy on first compile** (Turbopack
  recompiles middleware on host.ts change). Cosmetic.

## Post-PR fix: CI build (5d5d102)

Initial PR #7 had a `prebuild` script in `apps/web/package.json` that
attempted to symlink `../../.env.local` → `apps/web/.env.local` so
`next build` would pick up env even when `predev` hadn't run. Locally
this was harmless (the source exists). In CI the source doesn't exist
and `ln -sf` silently creates a *dangling* symlink; Next 15's env
loader then tries `stat .env.local`, gets ENOENT, and bails out before
falling back to `process.env`.

Fix: dropped the `prebuild` entirely. CI gets its env from the
workflow's Build step env block (already set in update_10's CI work);
no symlink needed. `predev` (the local-dev convenience) is unchanged.
Verified locally by removing `apps/web/.env.local` and running
`pnpm --filter @modules-fm/web build` with env exported via shell —
full route table builds cleanly. CI green at 2m24s.

Lesson for future per-app `.env.local` symlink scripts: gate on the
*source* file's existence (`test -e ../../.env.local && ln -sf …`),
not the *destination*. Better yet, rely on the workflow env block in
CI and reserve the symlink for local dev only.

## State

complete — `pnpm typecheck` 8/8, `pnpm build` 2/2, dev server boots,
all five getting-started §8 verification URLs render correctly,
oRPC mounted, Supabase cookie refresh wired, `handle_new_user`
trigger applied to local Postgres.

## For the next session

`apps/web` is the platform app. To add a route, decide whether it's
platform-shaped (`(platform)/...` — gets `AuthProvider`) or
tenant-shaped (`s/[host]/...` — pure public). To add an oRPC
procedure, add it in `@modules-fm/orpc` and it's automatically
reachable at `/api/orpc/<router>/<procedure>` from both
`createServerCaller` (RSC) and `app/orpc.ts` (client) — no app-side
wiring needed.

The next bootstrap chunks per update_01.md:
- **update_12** — `packages/module-kit` (types, `defineModule`,
  `defineBlock`, re-exports). The hero module needs this to exist.
- **update_13** — `packages/modules` shell + the hero module
  end-to-end (manifest, block schema, Render, Editor, registry).
  This is the first real consumer of every seam landed so far.

Two ground rules to carry forward into update_12:

1. **Vercel platforms pattern for middleware bouncing.** Same-host
   redirect, not cross-host. If you ever need a true cross-host
   redirect in dev, an HTML response with `window.location.replace`
   bypasses Next's same-origin Location stripping — but avoid
   reaching for it unless the same-host bounce genuinely doesn't
   fit the UX.

2. **127.0.0.1 / ::1 are root in `parseHost`.** Anything that
   bypasses `/etc/hosts` (curl, headless browsers) hits the
   loopback and would otherwise be misrouted as a custom-domain
   tenant.
