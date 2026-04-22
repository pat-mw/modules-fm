# update_16 — `/auth/reset-password/confirm` UI + Supabase redirect-allowlist fix

## Goal

Close the carried-forward open question: the `/auth/reset-password/confirm`
route exchanges the token from the email but had no "set new password"
form. Finish the flow so a user can actually complete the reset
end-to-end:

```
/reset-password  (enter email)
  → Supabase sends Mailpit email
  → user clicks link → http://127.0.0.1:54321/auth/v1/verify?token=…
  → Supabase 303 → /auth/reset-password/confirm#access_token=…&refresh_token=…
  → client-side callback: setSession(), router.replace(/reset-password/confirm)
  → /reset-password/confirm (form)
  → supabase.auth.updateUser({ password })
  → /dashboard?passwordReset=1
```

Off main (chain to update_15b is merged). One PR — small, self-contained.

## What actually landed

### `packages/auth`

- `src/server/actions.ts` — new `updatePassword({ password })` server
  action. Thin wrapper around `supabase.auth.updateUser({ password })`.
  Requires the session granted by the callback; returns the same
  `ActionResult` shape as the other actions.
- `src/components/SetNewPasswordForm.tsx` — new `'use client'` form.
  Two fields (password + confirm), Zod `min(8)` + cross-field match
  validation, calls `updatePassword` in a transition, navigates to
  `/dashboard?passwordReset=1` on success + `router.refresh()` so the
  dashboard picks up post-reset session.

### `apps/web`

- `app/(platform)/(auth)/reset-password/confirm/page.tsx` — new page.
  Gated on `requireSession('/reset-password?error=session_expired')`
  so direct visits without a session bounce to the top of the flow.
  Inherits the centred `(auth)` layout; renders the form +
  a "Back to dashboard" escape link.
- `app/(platform)/auth/reset-password/confirm/route.ts` — **deleted.**
  Replaced with…
- `app/(platform)/auth/reset-password/confirm/page.tsx` — new
  client-side callback page. Reads `window.location.hash` for
  `access_token` / `refresh_token`, calls
  `supabase.auth.setSession(...)` via the browser client, then
  `router.replace('/reset-password/confirm')` on success. See the big
  "Decisions made" note below for why this had to move from a route
  handler to a client page.

### `supabase/config.toml`

- `additional_redirect_urls` expanded from
  `["https://127.0.0.1:3000"]` (https, no path) to:
  ```
  [
    "http://127.0.0.1:3000/**",
    "http://localhost:3000/**",
    "https://127.0.0.1:3000",
  ]
  ```
  `supabase stop && supabase start` applied. Without the `/**`
  glob, Supabase silently replaces the requested `redirect_to` with
  `site_url`, which strips the `/auth/reset-password/confirm` path
  entirely and breaks the flow at its first hop.

## Verification

Full end-to-end flow from the preview browser, with Mailpit as the
SMTP sink:

| Step | Result |
|------|--------|
| `pnpm typecheck` | 11/11 pass |
| `GET /reset-password` | 200, form renders |
| Submit `pat@modules.fm` | 200, "If that address is registered…" status surfaces; Mailpit receives email |
| Email `Text` body URL | `http://127.0.0.1:54321/auth/v1/verify?token=…&redirect_to=http://localhost:3000/auth/reset-password/confirm` (full path preserved) |
| `curl -L` the verify link | 303 → `http://localhost:3000/auth/reset-password/confirm#access_token=…&refresh_token=…&type=recovery` |
| Preview navigates to the full hash URL | callback page reads hash, `setSession()` writes cookies, `router.replace('/reset-password/confirm')` |
| `/reset-password/confirm` | "Set a new password" form renders inside centred `(auth)` layout |
| Submit new password `Hello_123_new` | navigates to `/dashboard?passwordReset=1` |
| `POST /auth/v1/token?grant_type=password` with OLD password | `Invalid login credentials` |
| `POST /auth/v1/token?grant_type=password` with NEW password | 200 + JWT |
| `preview_logs(level=error)` | no server errors |

Post-verification, restored the original `Hello_123` password via the
Admin API so subsequent sessions continue to work with the documented
dev creds. `.env.local`'s `TEST_USER_PASSWORD` unchanged.

## Decisions made

- **Client-side callback page, not a route handler.** The original
  route handler assumed PKCE flow (`?code=`), but Supabase's verify
  endpoint returns the implicit flow (`#access_token=…`) when
  `resetPasswordForEmail` is triggered server-side — there's no
  client-side `code_verifier` stored at that point, so PKCE can't
  complete and GoTrue falls back to implicit. Hashes never reach the
  server, so a route handler can never see the tokens. A client
  component is the only option: read `window.location.hash`, call
  `supabase.auth.setSession(...)` via the browser client (which
  writes the @supabase/ssr cookies), then navigate. The tradeoff is a
  brief "Finishing password reset…" flash before the redirect; far
  better than a broken flow.
- **Two pages, not one.** The callback at `/auth/reset-password/confirm`
  and the form at `/reset-password/confirm` are intentionally separate.
  The callback runs client-side and has no real UI beyond a loading
  state; the form is a normal server-rendered page inside the
  centred `(auth)` layout and uses `requireSession()` as its gate.
  Merging would require making the form page a client component,
  which would mean the session gate runs in JS (brittle) or the
  form handles both "still loading hash" and "form" states. Keeping
  them split matches every other centred-auth page we have.
- **`router.push('/dashboard?passwordReset=1')` on success, not a
  redirect-to-login.** The user is signed-in at this point; sending
  them to `/login` would be a pointless extra hop. The `?passwordReset=1`
  query param is there so the (future) dashboard can optionally
  surface a one-time "password updated" notice without needing a
  separate endpoint.
- **`requireSession` redirects to `/reset-password?error=session_expired`**
  (not the default `/login`). A user landing on `/reset-password/confirm`
  without a session almost certainly came from an expired reset link;
  routing them back to the start of the reset flow is more useful
  than dumping them at login.
- **`additional_redirect_urls` uses `/**` glob, not a specific path.**
  Other auth flows will need different paths (magic link sign-in,
  email-confirm callback, invite acceptance). A wildcard keeps the
  allowlist coherent; origin is the real boundary.
- **Cross-field `.refine` on the Zod schema**, not two separate
  `useEffect` watchers. The refine's `path: ['confirm']` attaches
  the error to the confirm-field's `FormMessage`, which is exactly
  where the user expects to see it.
- **Client-side navigation (`router.replace`)**, not `window.location.replace`,
  after `setSession`. Preserves Next's RSC cache and makes
  `router.refresh()` on the form page cheap.
- **Kept the carried-forward `PLATFORM_ONLY_PATH_PREFIXES` list in
  middleware unchanged.** `/auth` and `/reset-password` are both
  already in there; both route groups this update touches are
  already protected from tenant-host leakage.

## Open questions / blockers

- **Hash-to-cookie latency can in theory race the redirect.** On
  slow hardware, `setSession` might still be flushing its cookie
  writes when `router.replace('/reset-password/confirm')` fires,
  causing `requireSession` to bounce. In practice the
  `@supabase/ssr` browser client writes cookies synchronously before
  the `setSession` promise resolves, so the `router.replace` inside
  `.then(...)` is already safely after the cookie is in place. If
  we ever see a flaky "session_expired" bounce in this flow, a
  one-tick `await new Promise(r => setTimeout(r, 0))` before the
  navigate would dispel any remaining doubt. Not doing it
  speculatively.
- **The "Finishing password reset…" UI flash is visible for ~200ms.**
  Fine for now; cosmetic polish later. Could be replaced with a
  pulsing shimmer or an actual spinner component — there's a
  `Button` with loading-state idiom but no standalone spinner in
  `@modules-fm/ui` yet.
- **`site_url` in config.toml is still `http://127.0.0.1:3000`.**
  `/etc/hosts` on dev machines usually maps `localhost` and
  `127.0.0.1` to the same loopback; the mismatch hasn't bitten so
  far but future flows that derive URLs from `site_url` (not from
  our `NEXT_PUBLIC_APP_URL`) will get `127.0.0.1`. Something to
  watch.

## State

complete — typecheck green, Mailpit end-to-end verified, new password
works against Supabase's password-grant endpoint, preview logs
error-free. One of the carried-forward open questions retires.
