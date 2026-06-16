# AUTH + tenant ownership (packages/auth + apps/web auth surfaces)

## Summary
modules.fm uses Supabase Auth (GoTrue) with a single shared `auth.users` table. Every authenticated identity is a TENANT OWNER/operator (artist) or a PLATFORM ADMIN — there is no concept of an end-user/fan/member who logs into a tenant's microsite. Sessions are cookie-based (`@supabase/ssr`), set on `modules.fm`/`localhost` only; tenant microsites under `s/[host]` are deliberately fully public and never read auth state (the layout even comments that it does not mount `AuthProvider`). Tenant ownership is modeled by two tables: `tenants.ownerId` (the creator) and `tenant_members(tenant_id, user_id, role: owner|editor|viewer)`; the dashboard resolves "which tenant does this user act on" by taking the first `tenant_members` row for the user. Authorization in oRPC is a procedure ladder: `publicProcedure → authedProcedure → tenantProcedure → moduleProcedure(slug)`, plus sibling `platformAdminProcedure` and `publicTenantProcedure` (no auth, tenant resolved from Host). The authed user reaches the procedure context lazily via `authedProcedure` calling `supabase.auth.getUser()` inside the middleware (not in `buildContext`), so public visitor procedures pay no auth round-trip. For the membership module this is the single biggest gap: the platform has no per-tenant member/fan account model, no member login on microsites, no scanner/door role, and no anonymous-buyer concept — all are greenfield.

## Doc/code drift
- architecture.mdx:965 says Supabase Auth supports 'email/OAuth', but packages/auth only implements email+password (signInWithPassword/signUpWithPassword in actions.ts:20-58); no OAuth provider wiring exists.
- architecture.mdx:966 describes the dashboard sidebar conditionally rendering the Admin link on auth.whoami().isPlatformAdmin and platformAdminProcedure enforcing it — both verified present (auth.ts:31-45, procedures.ts:158-173), no drift there; noting it as confirmed-accurate.

## Detailed findings
## 1. The auth model

**Supabase Auth, shared user table.** Architecture doc §12 states: "Supabase Auth — email/OAuth, shared user table for artists and platform admins." (apps/docs/content/docs/architecture.mdx:965). The auth package is thin: server + browser Supabase clients and session helpers.

- **Server client**: `createServerSupabaseClient()` builds an `@supabase/ssr` `createServerClient` reading cookies via Next `cookies()`. In RSC, cookie writes are a no-op (Next 15 forbids them; the catch swallows the error). Cookie refresh happens in middleware + Server Actions. (packages/auth/src/server/client.ts:16-40)
- **Browser client**: `createBrowserSupabaseClient()` is a per-tab singleton. (packages/auth/src/client/client.ts:16-23)
- **Session vs verified user**: `getSession()` returns cookie-derived state without hitting the auth server — fine for UI gating, NOT for authorization. `getUser()` re-validates the JWT against Supabase — authoritative, use it for any authz decision. `requireSession`/`requireUser` redirect to `/login?redirectTo=` when absent; `redirectIfAuthed(dest='/dashboard')` bounces signed-in users away from auth pages. (packages/auth/src/server/session.ts:15-68)
- **Auth actions** (server actions, set cookies): `signInWithPassword`, `signUpWithPassword` (returns `hasSession` — true when email confirmation is off in local dev; prod defers via `/auth/callback?next=/welcome`), `requestPasswordReset`, `updatePassword`, `signOut`. (packages/auth/src/server/actions.ts:20-103)
- **Forms**: `LoginForm` (redirects to `?redirectTo` or `/dashboard`), `SignupForm` (two-step → `/welcome`), reset forms. These are the ONLY auth UI surfaces. (packages/auth/src/components/LoginForm.tsx:29-95, SignupForm.tsx)
- **AuthProvider**: a client component dropped once in the platform layout. It subscribes to `onAuthStateChange` and `router.refresh()` only on real identity changes (user.id changed). Crucially: "Drop this once in the platform layout — tenant microsites never read auth state and should not mount it." (packages/auth/src/components/AuthProvider.tsx:8-13)

**How sessions work end-to-end:** middleware's `updateSupabaseSession()` runs ONLY on root hosts, calls `supabase.auth.getUser()` to trigger token refresh, and carries fresh cookies on the response. On tenant hosts it does NOT run — "We only run the refresh on root hosts — tenant microsites are fully public and never read auth state." (apps/web/middleware.ts:133-135, 168-196). Email-confirmation callback exchanges `?code` for a session at `/auth/callback`. (apps/web/app/(platform)/auth/callback/route.ts:18-39)

**Cookie scope** (a hard constraint for membership): "Auth cookies are set on `modules.fm` only (on `localhost` in dev). Tenant microsites are fully public and never read auth state." (architecture.mdx:972).

## 2. How the dashboard knows which tenant a user owns/manages

Two ownership concepts in `packages/db/src/schema/core.ts` (mirrored in architecture.mdx §schema):
- `tenants.ownerId` → `profiles.id` (the creator). (architecture.mdx:448; schema/core.ts)
- `tenant_members(tenant_id, user_id, role)` with `memberRole = ['owner','editor','viewer']`, PK `(tenant_id, user_id)`. (architecture.mdx:429, 453-461)
- `profiles` extends `auth.users` (`id == auth.users.id`) and carries `isPlatformAdmin` (default false). (architecture.mdx:433-439; schema/core.ts:188)

**Resolution path:** `tenants.listMine` joins `tenant_members → tenants` filtered by `tenantMembers.userId = context.user.id`. (packages/orpc/src/routers/tenants.ts:123-133). The dashboard layout calls `caller.tenants.listMine()`, redirects to `/welcome` if empty, and takes `myTenants[0]` as the active tenant — passing its id into `DashboardOrpcProvider` and stamping `x-tenant-id`. (apps/web/app/(platform)/dashboard/layout.tsx:42-94). The "primary tenant" rule today is literally "first `tenant_members` row, no ordering, DB-arbitrary" — documented as a placeholder until a tenant-switcher lands. (packages/orpc/src/caller-helpers.ts:21-25, 46-56)

**Tenant creation:** `tenants.create` (an `authedProcedure`) inserts the tenant with `ownerId = context.user.id` AND a `tenant_members` row with role `owner`, in one transaction. This is the only place ownership is granted via signup. (tenants.ts:188-228)

## 3. Roles

Three orthogonal authorization seams:
- **Platform admin**: `profiles.isPlatformAdmin` boolean. Gated in `platformAdminProcedure` (authed + flag check) and in `/admin/layout.tsx`. No signup path flips it — production grants it manually via SQL; the local seed always grants it. (procedures.ts:158-173; apps/web/app/(platform)/admin/layout.tsx:37-45; getting-started.mdx:295; architecture.mdx:966)
- **Tenant role**: `tenant_members.role` (owner/editor/viewer), enforced in `tenantProcedure`. (procedures.ts:108-149)
- **Module gate**: `tenant_modules` row existence, enforced in `moduleProcedure(slug)`. (procedures.ts:190-217)

There is no `super_admin` distinct from platform admin in this repo (only `isPlatformAdmin`).

## 4. END-USER vs OWNER (pivotal for membership) — answer: NO end-user concept exists

Every authenticated identity in the system is a tenant operator or platform admin. I searched the whole microsite tree and oRPC/auth/modules packages for any fan/member/customer/buyer/attendee/subscriber/viewer-account concept: the ONLY hit in `apps/web/app/s/**` is the layout comment "Deliberately does NOT mount `AuthProvider` — tenant microsites are fully public and never read auth state." (apps/web/app/s/[host]/layout.tsx:36-38). No microsite route reads `getUser`/`getSession`/cookies. The word "member" everywhere refers to `tenant_members` (the artist's team), never a fan.

- **Microsites are public.** Middleware blocks `/login`, `/signup`, `/auth`, `/dashboard`, `/admin` on tenant hosts by redirecting to `/` on the same host — so a fan literally cannot reach a login surface on a tenant subdomain today. (apps/web/middleware.ts:61-68, 116-122)
- **Public procedures carry no identity.** `publicTenantProcedure` resolves tenant from Host only and attaches NO `member`/user; `TenantContextExtras.member` is explicitly "absent for public visitor procedures (where there is no caller user)." (procedures.ts:227-259; context.ts:64-73). Architecture §RLS: "Public-facing procedures ... run with the service role and enforce scoping manually from the resolved host." (architecture.mdx:635)
- **RLS is keyed to tenant operators.** The standard policy checks `tenant_members.user_id = auth.uid()` — i.e. only team members, never a fan. (architecture.mdx:624-633)

Conclusion: a microsite cannot have its own logged-in users distinct from the artist who owns it. This is a **platform-level gap** the membership module must close.

## 5. How auth integrates with oRPC procedures

- `buildContext({headers})` is intentionally light: returns `{ user: null, db, headers }` — it does NOT fetch the user (avoids a Supabase hop for public traffic). (context.ts:94-104)
- `authedProcedure` middleware lazily calls `createServerSupabaseClient().auth.getUser()`, throws `unauthorized()` on failure, and puts a narrow `AuthUser = {id, email}` on context via `next({context:{...context, user}})`. Downstream handlers see `context.user` non-null. (procedures.ts:87-95; context.ts:37-40)
- `tenantProcedure` reads `x-tenant-id` header (set by the dashboard caller), verifies a `tenant_members` row for `(tenantId, user.id)`, loads the tenant, attaches `{tenant, member, getTenantModule}`. (procedures.ts:108-149)
- Server-side calls go in-process via `createServerCaller(headers)` / `createRouterServerCaller(router, headers)` (no HTTP); the headers carry cookies so `getUser()` works. The single-tenant convention helpers (`callerForTenant`, `buildTenantHeaders`, `resolveCallerTenantId`) compute the user's primary tenant and stamp `x-tenant-id`. (packages/orpc/src/client/server.ts:49-72; caller-helpers.ts:68-116)
- The browser client posts to `/api/orpc`; the fetch handler rebuilds context per request from `request.headers`. (server/handler.ts:36, 59)
- `auth.me` (public, returns user-or-null) and `auth.whoami` (authed, returns `{user, isPlatformAdmin, displayName}`) are the session-read endpoints. (packages/orpc/src/routers/auth.ts:14-45)

## 6. Members router status

`members.list` is real (lists `tenant_members` joined to profiles for the current tenant). `members.invite/updateRole/remove` are NOT_IMPLEMENTED stubs — invite is explicitly blocked on `@modules-fm/email` (update_15) and an invite-token table that doesn't exist yet. (packages/orpc/src/routers/members.ts:19-68). This matters: even tenant-TEAM invites aren't wired, so fan/member onboarding has zero scaffolding.

## Doc/code drift observed
- Architecture §12 says auth is "email/OAuth" (architecture.mdx:965) but the code only implements email+password (signInWithPassword/signUpWithPassword); no OAuth provider wiring exists in packages/auth. Minor drift.
- Otherwise the auth/authz docs (§12, §RLS, schema) match the code closely.

## Reuse for Farrago
REUSABLE AS-IS for the tenant-OWNER side (Farrago the promoter using the dashboard): the Supabase-Auth + tenant_members(owner) + authedProcedure/tenantProcedure/moduleProcedure ladder works unchanged. Build all ticketing/events/membership MANAGEMENT routes on moduleProcedure('<slug>') to inherit auth + tenant-scope + module-enabled gating for free (as members.list uses tenantProcedure, members.ts:21). Door-staff scanner read/validate endpoints can sit behind moduleProcedure('ticketing') IF each door-staff gets a real Supabase login + a tenant_members editor/viewer row, and /scan is gated in the dashboard the same way /admin is (requireUser + role check, admin/layout.tsx:28-45) — lowest friction, NO platform change. MEMBER LOGIN needs a NEW parallel identity surface the platform lacks: do NOT reuse tenant_members (means operator); the membership module should own m_membership_members(tenant_id,user_id) plus a new oRPC rung modeled on publicTenantProcedure (resolve tenant from Host, procedures.ts:227-259) + a member-session lookup, reusing resolveTenant and packages/auth cookie helpers. Member pages mount under s/[host]/(modules)/membership/* (where shows mounts), but unlike today's public microsite layout you must add auth/cookie reading there (currently deliberately absent, s/[host]/layout.tsx:36). Anonymous buyers reuse publicTenantProcedure (no identity), keying tickets to email + a signed token.

## Gaps for Farrago
- NO per-tenant END-USER/member accounts exist. Every identity is a tenant operator (tenant_members) or platform admin (profiles.isPlatformAdmin). There is no member/fan table, no member login surface, and microsites are architecturally public. The membership module must introduce an entirely new end-user identity layer — this is the single biggest platform gap (procedures.ts:227-259; architecture.mdx:972; s/[host]/layout.tsx:36).
- Auth cookies are scoped to modules.fm / localhost root host ONLY; middleware refreshes sessions only on root hosts and actively BLOCKS /login,/signup,/auth on tenant hosts by redirecting to / (middleware.ts:61-68,116-135). A member logging into farrago.modules.fm has nowhere to log in and no cookie domain that survives. The platform needs either (a) member auth served on the root host with cookie sharing to subdomains, or (b) a per-tenant auth surface that the microsite is allowed to host — neither exists.
- Tenant microsite layout deliberately does NOT mount AuthProvider and never reads auth state (s/[host]/layout.tsx:36-38). 'My Tickets', member-gated free-QR, and member nav all require auth-aware microsite rendering, which would require editing apps/web's s/[host] tree — contradicting the 'do not edit apps/web' constraint. There is no module hook today to inject auth/session reads into the public microsite layout.
- NO scanner/door-staff role primitive. The only roles are owner/editor/viewer (tenant_members) and isPlatformAdmin. A cookie-gated, non-owner scanner role must be expressed by either (a) reusing tenant_members viewer + a custom dashboard gate, or (b) a brand-new module-owned scanner credential/PIN. Nothing in auth supports a scoped, non-Supabase scanner session today.
- NO anonymous-buyer concept. publicTenantProcedure carries no identity at all and public procedures run with the service role (architecture.mdx:635). Ticketing must invent buyer identity from email + a signed/QR token with manual authorization, since there is no user id to attach a ticket to. No token-signing/QR/email infra exists in the repo.
- oRPC has no rung for 'authed END-USER scoped to a public tenant host'. The ladder is publicProcedure→authedProcedure→tenantProcedure (x-tenant-id, operator) | publicTenantProcedure (host, anonymous). A new procedure that resolves tenant from Host AND verifies a member session is required and does not exist (procedures.ts:51-259).
- members.invite/updateRole/remove are unimplemented and invite depends on a not-yet-built @modules-fm/email package and invite-token table (members.ts:36-67; getting-started.mdx:254). Even operator-team invites lack scaffolding, so member sign-up / invite / verification email flows for the membership module are fully greenfield.
- Cross-module dependency is unsupported and intersects auth: membership→ticketing→events. RLS and module isolation explicitly forbid one module querying another's tables (architecture.mdx, §RLS), and moduleProcedure gates only on the single slug. A member-authed procedure that needs to issue a ticket (ticketing) for an event (events) has no sanctioned cross-module path.
- isPlatformAdmin can only be granted manually via SQL (no signup path flips it; seed-only in dev — getting-started.mdx:295). Not a member-flow blocker, but means any 'Farrago super-operator' provisioning is out-of-band.
- Doc drift: architecture.mdx:965 advertises 'email/OAuth' but only email+password is implemented in packages/auth — do not assume OAuth is available for member login.

## Open questions
- Where will member auth cookies live? modules.fm root only (current constraint, architecture.mdx:972) forces a root-hosted login + cross-subdomain cookie strategy, OR the platform must allow tenant hosts to host their own auth surface (middleware currently blocks /login on tenant hosts, middleware.ts:116-122).
- Should members be rows in the same Supabase auth.users table (shared with operators, distinguished by absence of tenant_members + presence of a membership row) or a fully separate auth project/instance? Shared keeps one GoTrue but risks an operator-vs-fan identity collision.
- Can the membership module inject auth-aware rendering into the public s/[host] microsite layout WITHOUT editing apps/web? Today there is no module hook for that (layout is hardcoded public, s/[host]/layout.tsx).
- Will the scanner role be a real Supabase login (tenant_members viewer) or a lightweight module-owned PIN/credential? The former reuses existing gating; the latter needs new cookie/session primitives.
- How does a member-authed procedure legally reach ticketing+events tables given module isolation/RLS forbids cross-module table access (architecture.mdx §RLS)? Needs a sanctioned inter-module call pattern that doesn't exist.

## Citations
- `apps/docs/content/docs/architecture.mdx:965-972` — Supabase Auth, shared user table for artists and platform admins; auth cookies set on modules.fm only; microsites public
- `packages/auth/src/server/session.ts:15-68` — getSession (cookie-derived, UI gating) vs getUser (re-validates JWT, authz); requireUser/redirectIfAuthed
- `packages/auth/src/server/actions.ts:20-103` — signInWithPassword/signUpWithPassword(hasSession)/requestPasswordReset/updatePassword/signOut — only email+password, no OAuth
- `packages/auth/src/components/AuthProvider.tsx:8-13` — AuthProvider must only mount in platform layout; tenant microsites never read auth state
- `packages/orpc/src/context.ts:94-104` — buildContext returns user:null and does not fetch user; auth fetched lazily
- `packages/orpc/src/procedures.ts:87-95` — authedProcedure calls supabase.auth.getUser() and attaches AuthUser to context
- `packages/orpc/src/procedures.ts:108-149` — tenantProcedure verifies tenant_members for (x-tenant-id, user.id) and attaches tenant+member
- `packages/orpc/src/procedures.ts:158-173` — platformAdminProcedure gates on profiles.isPlatformAdmin
- `packages/orpc/src/procedures.ts:227-259` — publicTenantProcedure resolves tenant from Host only, attaches no user/member
- `packages/orpc/src/context.ts:64-73` — TenantContextExtras.member absent for public visitor procedures (no caller user)
- `packages/orpc/src/routers/tenants.ts:188-228` — tenants.create inserts tenant ownerId=user and tenant_members owner row in one tx
- `packages/orpc/src/routers/tenants.ts:123-133` — listMine resolves user's tenants via tenant_members join
- `packages/orpc/src/caller-helpers.ts:21-25,46-56` — primary tenant = first tenant_members row, DB-arbitrary, placeholder for switcher
- `apps/web/app/(platform)/dashboard/layout.tsx:39-94` — dashboard layout requireSession then listMine, redirect /welcome if none, take myTenants[0]
- `apps/web/app/(platform)/admin/layout.tsx:28-45` — admin layout: requireUser + tenant check + profiles.isPlatformAdmin else redirect /dashboard
- `apps/web/app/s/[host]/layout.tsx:36-38` — tenant microsite layout deliberately does NOT mount AuthProvider — fully public
- `apps/web/middleware.ts:61-68,116-122,133-196` — middleware refreshes Supabase cookies only on root hosts; blocks /login,/auth etc on tenant hosts
- `apps/docs/content/docs/architecture.mdx:624-635` — RLS standard policy keyed to tenant_members.user_id = auth.uid(); public procedures use service role
- `apps/docs/content/docs/architecture.mdx:429-461` — profiles extends auth.users with isPlatformAdmin; tenant_members role enum owner/editor/viewer
- `packages/orpc/src/routers/auth.ts:14-45` — auth.me (public, user-or-null) and auth.whoami (authed, +isPlatformAdmin)
- `packages/orpc/src/routers/members.ts:19-68` — members.invite/updateRole/remove are NOT_IMPLEMENTED; invite blocked on email package + token table
- `apps/docs/content/docs/getting-started.mdx:281-295` — seed grants isPlatformAdmin to dev user; prod grants admin manually via SQL, no signup path flips it
- `apps/web/app/(platform)/auth/callback/route.ts:18-39` — auth callback exchanges ?code for session, redirects to ?next (default /dashboard)
- `packages/orpc/src/client/server.ts:49-72` — createServerCaller builds in-process caller from request headers (carries cookies)
