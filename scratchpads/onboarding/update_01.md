# update_01 — two-step signup + subdomain claim

## Goal

Split signup into two explicit steps, create the "claim your subdomain" onboarding surface, and plug a no-tenant redirect gate so signed-in users who never finished step 2 can resume onboarding instead of landing on a broken dashboard.

Parallel workstream, not part of the `mvp-surfaces/` slice plan. Based off `origin/mvp-surfaces/update-06-page-builder` (PR #21 tip) so it doesn't block `main`; GitHub will auto-retarget the PR base to `main` as the upstream stack merges.

## What changed

### Server

- `packages/orpc/src/routers/tenants.ts` — added `checkSlugAvailability: authedProcedure` returning the discriminated union `{ available: true } | { available: false; reason: 'invalid' | 'reserved' | 'taken' }`. Pure format + reserved checks short-circuit before any DB roundtrip (no query for invalid/reserved inputs). Also hardened `create`: `name` is now optional and defaults to the slug; the insert + membership pair runs inside a Drizzle `db.transaction`; Postgres `23505` on the `tenants_slug_idx` unique constraint is caught and re-thrown as a typed `CONFLICT` so the concurrent-signup race is graceful instead of a 500.
- `packages/auth/src/server/actions.ts` — `signUpWithPassword` now returns `{ ok: true; hasSession: boolean } | { ok: false; error }`. `hasSession` comes from `data.session !== null` (Supabase returns a session immediately when confirmation is off, null otherwise). `emailRedirectTo` was updated to `/auth/callback?next=/welcome` so the production "click the link" flow routes to step 2, not `/dashboard`.

### UI

- `packages/auth/src/components/SignupForm.tsx` — on `ok && hasSession`, `router.push('/welcome')`. On `ok && !hasSession`, kept the existing "check your inbox" screen. Confirm-password field deliberately kept despite the mockup omitting it.
- `apps/web/app/(platform)/(auth)/_components/auth-chrome.tsx` (new) — shared chrome: inline dot-grid + `modules.fm` wordmark (SVG, no asset import), mono tracker ("SIGN UP · STEP 1 OF 2", "WELCOME · STEP 2 OF 2"), big heading, optional subtitle. Lives in `apps/web` rather than `packages/ui/brand/` per the carry-forward ground rule about app-specific chrome.
- `apps/web/app/(platform)/(auth)/layout.tsx` — widened container from `max-w-sm` to `max-w-md` so the new heading + subtitle have room to breathe.
- `apps/web/app/(platform)/(auth)/signup/page.tsx` — wrapped in `<AuthChrome step="Sign up" stepNumber={1}>`; heading copy updated to "Create your account."
- `apps/web/app/(platform)/(auth)/welcome/page.tsx` (new) — server component. `requireSession()` → `tenants.listMine()` → redirect to `/dashboard` if the caller already has a tenant → render chrome + `<SubdomainPicker />`.
- `apps/web/app/(platform)/(auth)/welcome/_components/subdomain-picker.tsx` (new) — client. Debounced (400ms) `orpc.tenants.checkSlugAvailability` query drives five visible states (idle/checking/available/invalid/reserved/taken). Input has an inline `.modules.fm` suffix adornment. Submit calls `orpc.tenants.create` with just the slug; on success → `router.push('/dashboard')`; on `CONFLICT` → invalidate the availability query so the UI flips to "taken" with fresh data. No suggestion chips — simple "try another" messaging, as decided this session.

### Gates

- `apps/web/app/(platform)/dashboard/layout.tsx` — added `if (myTenants.length === 0) redirect('/welcome')` after `requireSession()`. This is the outer layout, so it covers both the `(shell)` routes and the full-viewport page builder at `pages/[pageId]/*` (which lives outside the `(shell)` group and only inherits this outer layout).
- `apps/web/app/(platform)/admin/layout.tsx` — same gate, inserted between `requireUser()` and the `isPlatformAdmin` check. A tenant-less admin onboards first, then their admin flag kicks in when they revisit.

### Infrastructure

- `QueryClientProvider` was already mounted at `apps/web/app/providers.tsx` (wired during bootstrap update_10) — nothing to add on the TanStack Query side.

## Decisions made

- **Suggestions algorithm dropped.** Originally planned to bundle catalogue-aware suggestion chips into the taken response. User pivoted mid-session to keep it simple — just validate + feedback. Saved ~200 lines of server + client code and removed the need for a golden-list vitest. If we want suggestions later, the `checkSlugAvailability` shape still leaves room (add an optional `suggestions: string[]` on the taken branch) without a breaking change.
- **Confirm-password kept** despite the mockup omitting it, per the user's explicit request.
- **Chrome lives in `apps/web`, not `packages/ui/brand/`.** App-specific composition of existing primitives — not worth inflating the shared UI package for two routes.
- **No display-name collection on step 2.** `handle_new_user` seeds `profiles.display_name` from user metadata when present. Deferred to a later settings page.
- **Single procedure owns format + reserved + DB check.** One round-trip covers all five UI states. Pure checks short-circuit before any DB work — reserved slugs (`admin`, etc.) never hit the database.
- **`tenants.create` uses the unique constraint as race backstop.** Transaction + catch `23505`. Concurrent signups against the same free slug produce one success and one typed CONFLICT rather than a 500.
- **`/welcome` lives inside the `(auth)` route group.** The group's centered layout matches the step-2 visual treatment; the layout has no "redirect if signed in" logic, so hosting an authed route there is safe.
- **Outer dashboard/layout.tsx is the single no-tenant gate**, not `(shell)/layout.tsx`. The page builder lives outside `(shell)` and would otherwise slip through the gate.

## Verification

- `pnpm typecheck` — 11/11 green.
- `pnpm modules:check-mount-paths` — green.
- `pnpm modules:check-vercel-json` — green.
- `pnpm -F @modules-fm/web build` — clean; `/welcome` compiled as a dynamic route (16.3 kB First Load JS); `/signup` still static.
- Runtime walk-through against a local stack (Next dev + Supabase) on port 3100:
  - Fresh signup (`onboarding-test-2604@example.com`) → landed on `/welcome` immediately after step 1.
  - `admin` → "that subdomain is reserved" (no DB query fired — pure short-circuit).
  - `demo` (seed tenant) → "that subdomain is taken".
  - `-bad-` → "Use 2–32 lowercase letters, numbers, or hyphens. No leading or trailing hyphen."
  - `luna-test-site` → "luna-test-site.modules.fm is available." + CTA enabled.
  - Submit → server logged `POST /api/orpc/tenants/create 200`, redirected to `/dashboard`, sidebar shows `luna-test-site`.
  - Refresh `/welcome` with the tenant in place → 307 to `/dashboard` (server-side guard).
  - Sign out, sign up as a second user (`onboarding-dropout-2604@example.com`), close the tab at `/welcome`, then sign in again → lands on `/welcome`, not `/dashboard` (the mid-flow drop-off gate).

## Open questions / blockers

- None.

## State

complete.

## For the next session

The new oRPC procedure is `tenants.checkSlugAvailability` at `packages/orpc/src/routers/tenants.ts`. Shape:

```ts
{ available: true } | { available: false; reason: 'invalid' | 'reserved' | 'taken' }
```

Only hits the DB on well-formed, non-reserved inputs. `tenants.create` now accepts an optional `name` (defaults to slug) and is race-safe via a Drizzle transaction + `23505` catch.

The `/welcome` route at `apps/web/app/(platform)/(auth)/welcome/` is step 2 of onboarding. It gates on session + "does not already have a tenant". Fresh signup lands here from `SignupForm` via `router.push('/welcome')` when `hasSession` is true; the email-confirmation branch (prod-only) also points at `/welcome` via the updated `emailRedirectTo`.

Two no-tenant gates live at `apps/web/app/(platform)/dashboard/layout.tsx` (outer — covers both shell and page builder) and `apps/web/app/(platform)/admin/layout.tsx`. Any other surface that expects a tenant should rely on these gates rather than re-deriving the check.

If a future session wants to add subdomain suggestions: extend `SlugAvailability` with an optional `suggestions: string[]` on the taken branch. A pure `generateCandidates(slug: string): string[]` helper can live at `packages/tenant/src/suggestions.ts` + a vitest pinning the output for golden cases. The client already has debounce + AbortController semantics via TanStack Query's queryKey replacement — only need to render chips.
