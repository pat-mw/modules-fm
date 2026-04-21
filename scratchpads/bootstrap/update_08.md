# update_08 — `packages/auth` (Supabase clients + session + forms)

## Goal

Land the auth seam between Supabase and the rest of the stack: server +
browser client factories, session helpers for RSC, server actions for the
auth mutations, and the three auth forms (Login / Signup / Reset) built on
`@modules-fm/ui` primitives. Subpath exports (`/server`, `/client`,
`/components/*`) keep server-only code out of the client bundle and vice
versa.

## What changed

- `packages/auth/package.json` — subpath exports `./server`, `./client`,
  `./components/*`. Runtime deps: `@supabase/ssr@0.5`, `@supabase/supabase-js@2`,
  `react-hook-form`, `zod`, `@hookform/resolvers`, workspace `@modules-fm/env`
  and `@modules-fm/ui`. Peer deps: `next@^15`, React 19. Dev deps: workspace
  tsconfig, types, `next` for types at typecheck time.
- `packages/auth/tsconfig.json` — extends `react-library.json` with
  `noEmit` (source-only package, same pattern as `packages/ui`).
- `packages/auth/src/server/client.ts` — `createServerSupabaseClient()`
  using `@supabase/ssr`'s `createServerClient` + Next 15 async `cookies()`.
  Cookie `setAll` wrapped in `try/catch` so RSC callers (where cookies are
  read-only) silently no-op; middleware and server actions handle refresh.
- `packages/auth/src/server/session.ts` — `getSession`, `getUser`,
  `requireSession(redirectTo='/login')`, `requireUser(...)`. Paired so
  callers can pick unverified (cheap, UI gate) vs verified (authoritative,
  pre-authorization) reads.
- `packages/auth/src/server/actions.ts` — `'use server'` module exporting
  `signInWithPassword`, `signUpWithPassword`, `requestPasswordReset`,
  `signOut`. All return a tagged-union `ActionResult = { ok: true } | { ok:
  false; error }` so forms can render errors without throwing. `signOut`
  redirects (returns `never`).
- `packages/auth/src/server/index.ts` — barrel for the `/server` subpath.
- `packages/auth/src/client/client.ts` — `createBrowserSupabaseClient()`,
  singleton-per-tab (keeps a single auth-state listener + realtime socket).
- `packages/auth/src/client/index.ts` — barrel for `/client`.
- `packages/auth/src/components/LoginForm.tsx` — zod-validated email+password,
  react-hook-form + `useTransition`, on success `router.push(redirectTo ??
  '/dashboard')` and `router.refresh()`. Reads `redirectTo` from search
  params so `requireSession()`'s round-trip works transparently.
- `packages/auth/src/components/SignupForm.tsx` — email+password+confirm,
  shows a "check your inbox" panel on success (Supabase email confirmation
  may be required; the form doesn't assume an immediate session).
- `packages/auth/src/components/ResetPasswordForm.tsx` — email, renders a
  neutral "if that address is registered…" message on success so we don't
  disclose account existence.
- `packages/auth/src/components/AuthProvider.tsx` — thin client component
  that subscribes to `onAuthStateChange` and calls `router.refresh()` on
  `SIGNED_IN` / `SIGNED_OUT` / `TOKEN_REFRESHED` / `USER_UPDATED`. No
  context value exported — all auth reads go through the server helpers.
- `pnpm install` — adds 13 packages (`@supabase/ssr`, `@supabase/supabase-js`
  and their transitive deps). 9 workspace projects now.
- `pnpm typecheck` → 5/5 pass. `pnpm build` → 1/1 pass (ui-smoke cached).

## Decisions made

- **`@supabase/ssr`, not the older `@supabase/auth-helpers-nextjs`.**
  auth-helpers is deprecated upstream; `@supabase/ssr` is the package the
  Supabase docs now point at for Next.js App Router. It's also the one
  that handles async `cookies()` cleanly (awaiting the cookie store inside
  the factory).
- **Factory returns `Promise<SupabaseClient>` on the server.** Next 15's
  `cookies()` is async, so the factory must be awaited. Callers are all
  already in async contexts (RSC, route handlers, server actions), so the
  extra `await` is free.
- **`getSession` + `getUser` both exported.** `getSession` reads cookies
  only (cheap, for UI gating). `getUser` round-trips to Supabase to verify
  the JWT (authoritative, for authorization decisions). The docstring
  spells out which to use where. Prior bootstrap-era projects have hit
  bugs from conflating the two — pre-labeling helps.
- **Actions return `ActionResult` instead of throwing.** React Server
  Actions that throw become full-page errors; a tagged union lets the
  form render inline error state and preserve the filled-in email. The
  `signOut` helper still `redirect()`s (returns `never`) because a
  successful sign-out always wants the navigation.
- **Reset form response is neutral.** `{ ok: true }` regardless of whether
  Supabase found the address (Supabase also doesn't disclose). The UI says
  "if that address is registered, we've sent a reset link" — same stance.
- **Singleton browser client.** Without memoisation, every component that
  calls `createBrowserSupabaseClient()` spawns a fresh auth-state listener
  and (if used) a fresh Realtime socket. Cached module-level variable is
  the documented pattern in the Supabase SSR guide.
- **`AuthProvider` has no context value.** All reads go through
  `@modules-fm/auth/server`, so there's no client-side hook surface to
  expose. The component's only job is wiring `onAuthStateChange` →
  `router.refresh()`. Keeping it empty avoids offering an alternative
  auth-read path that would duplicate server truth.
- **Didn't take a `db` dep yet.** Monorepo doc lists `db` as a dependency
  "for profiles writes", but update_06 established that `profiles` is
  populated by a Supabase trigger on `auth.users` insert (the trigger
  itself isn't written yet — see open questions). If we later need to
  backfill profile fields from signup metadata, we can add `db` and a
  write. For now the package stays trigger-dependent.
- **Peer dep on `next`.** The `/server` subpath imports `next/headers` and
  `next/navigation`. Declaring `next` as a peer (not runtime) dep matches
  how a monorepo package that runs inside a Next app should be wired.

## Open questions / blockers

- **`handle_new_user` trigger not yet written.** architecture.md §5 and
  update_06 both assume a trigger copies `auth.users.id` (and display name
  / avatar) into `public.profiles` on user insert. When `apps/web`
  (update_11) or seeding (update_16) tries to sign a user up, the first
  `SELECT` against `profiles` will miss. Plan: land the trigger as a
  migration in `packages/db` when it's actually needed — `update_11`
  smoke-testing `/login` is probably the forcing function.
- **`/auth/callback` and `/auth/reset-password/confirm` routes don't
  exist yet.** `signUpWithPassword` and `requestPasswordReset` point
  Supabase at those URLs for the post-email-click landing. Those routes
  land with `apps/web` (update_11). Until then, clicking a confirmation
  email will 404 locally — documented so the smoke test doesn't surprise.
- **No middleware yet.** `@supabase/ssr` encourages a Next middleware that
  refreshes the auth cookie on every request (otherwise tokens expire
  client-side between RSC reads). Middleware lives in `apps/web`
  (update_11) — the auth package deliberately doesn't ship one, since
  middleware is a per-app concern and mixing it into a library would
  force every app that uses `@modules-fm/auth` to adopt our specifics.
- **No runtime verification in this PR.** `packages/auth` is source-only.
  Typecheck + build are the verification CI can do on its own. End-to-end
  exercise (sign in, read session in an RSC, sign out) happens when
  `apps/web` lands.

## State

complete — `pnpm typecheck` (5/5) and `pnpm build` (1/1) pass; 9 workspace
projects installed clean.

## For the next session

`packages/auth` is the single source of truth for anything auth-shaped.
Import server factories and helpers from `@modules-fm/auth/server` in
RSCs/route handlers/server actions; import the browser client from
`@modules-fm/auth/client` in client components; import the forms from
`@modules-fm/auth/components/{LoginForm,SignupForm,ResetPasswordForm}`.
Drop `<AuthProvider>` once at the top of the platform layout (never in
`s/[host]/…`).

Before the forms do anything useful end-to-end, `apps/web` needs:
1. A middleware that refreshes Supabase cookies (`@supabase/ssr`'s
   `updateSession` pattern).
2. `/auth/callback` and `/auth/reset-password/confirm` routes to handle
   the email-click landings.
3. A `handle_new_user` migration in `packages/db` to keep `profiles` in
   sync with `auth.users`.

Those belong to update_11 (`apps/web` skeleton) — don't preempt them here.

Next in the bootstrap plan: update_09 — `packages/tenant` (edge-safe
`host.ts`, reserved subdomains, DB-backed `resolve.ts` with
`unstable_cache`, invalidation helpers). Dual subpath exports `/host`
(edge) and root (Node).
