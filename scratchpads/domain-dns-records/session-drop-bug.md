# Session drop on server-action POST (suspected regression)

## Symptom

Signed-in user on any `/dashboard/**` page. The first server-action
POST works; subsequent POSTs (or sometimes the very first) cause the
browser to navigate to `/` (marketing home), where `document.cookie`
is empty and the header shows Sign in / Get started. Re-sign-in and
the pattern repeats.

Observed consistently across verification sessions on branch
`fix/domains-dns-records`. Reproducible both with local Supabase
(`NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`) and prod Supabase
(`…supabase.co`) configs in `.env.local`.

## Minimal repro

1. `pnpm db:seed` (creates test user + demo tenant).
2. `pnpm dev` (apps/web on :3000).
3. `http://localhost:3000/login` → sign in with the `TEST_USER_*`
   credentials.
4. Arrive at `/dashboard`. Navigate to `/dashboard/domains`.
5. Type any valid apex in the Custom Domain input.
6. Click **Save**.
7. **Expected**: paired card appears in `Your domains`, stays on
   `/dashboard/domains`, still signed in.
8. **Observed (MCP preview)**: DB row lands (or errors legibly), but
   the browser is redirected to `/`, session cookie is gone.
   Server logs show `POST /dashboard/domains 303` followed by
   `GET / 200`.

Other server actions on the same page repro the same symptom:
- `/dashboard/domains` → Remove button
- `/dashboard/modules` → Enable / Disable toggle
- `/dashboard/pages/:id` → Save (though the editor uses the
  local-first drafts collection, so this is a single server
  action per explicit Save)

## What I ruled out

- **Not the new `domains.add` code path.** Pre-existing server
  actions (tenantModules Enable/Disable; pages save) also drop
  the session in the MCP preview browser. Repro predates the PR's
  changes to the domains seam — confirmed by running against the
  pre-PR `main` branch in an earlier session.
- **Not the env flip.** Repro against both local and prod Supabase
  URLs.
- **Not SWR polling starving the server.** Server logs show 200s
  for the polling `getDomainStatus` calls; only the mutating
  action produces a 303-to-`/`.
- **Not my try/catch in the server action.** My action's try/catch
  only catches `ORPCError`s from the `caller.domains.add` call;
  Next's `redirect('/login')` from inside `callerForTenant` →
  `requireUser('/login')` throws a sentinel that Next reraises at
  the framework boundary, so it's unrelated.

## Candidate root causes

1. **Supabase SSR cookie refresh race.** `createServerSupabaseClient`
   writes cookies via `cookieStore.set(...)` during a refresh. In
   Server Actions this should succeed, but the client is shared via
   `@modules-fm/auth/server` and called from both the page-render
   path and the action path within a single request. If the refresh
   token lands in the response headers but the client fetch request
   has already committed its `Set-Cookie` write, the subsequent
   request arrives with a stale cookie → `getUser()` returns null
   → `requireUser()` redirects to `/login` → server-action wrapper
   redirects to that URL's `redirectTo` target (which might resolve
   to `/`).
2. **Middleware not refreshing for server-action POSTs.** Next
   middleware usually invokes a Supabase-SSR "update session" helper
   on every request to keep the refresh-token cookie fresh. If our
   middleware doesn't treat server-action POSTs the same as GETs,
   the session won't be refreshed and the expired access token
   surfaces inside the action.
3. **Preview MCP browser cookie-jar isolation.** The MCP Chrome
   extension may isolate cookie storage per tool invocation in a
   way that strips the `HttpOnly` Supabase cookies on navigation
   triggered by `window.location.href =`. If the repro doesn't fire
   in a hand-driven browser, this is the answer — MCP-specific and
   not a user-facing issue.

## Please try manually to confirm

**On localhost** — the most important variant:

```bash
cd /Users/patmw/dev/modules-fm
# flip `.env.local` to local Supabase (uncomment local lines, comment
# prod). Then:
supabase status || supabase start
pnpm install --frozen-lockfile
pnpm db:seed
pnpm dev
```

1. Open Chrome normally (not via MCP). Incognito window is fine.
2. Sign in at `http://localhost:3000/login`.
3. Open Chrome DevTools → Network tab, filter for "domains".
4. `/dashboard/domains` → type an apex → Save.
5. Watch the Network tab:
   - Does `POST /dashboard/domains` return 200 or 303?
   - If 303, what's the `Location` response header?
   - Does the row land in `custom_domains` table?
6. Report back what you see.

**On production** — same flow against `modules.fm` once the PR
merges.

If the symptom does NOT reproduce outside the MCP browser, this is
a harness-specific quirk and the PR is fine. If it DOES reproduce,
we've got a genuine session-refresh bug to chase separately.

## Why it matters to the PR

This PR (`fix/domains-dns-records`) does three things in the server
action:
1. Wraps the `caller.domains.add` call in try/catch to surface
   `DomainsAlreadyRegisteredError` / `CONFLICT` cleanly.
2. Resurrects soft-removed rows on re-add.
3. Returns a discriminated `{ ok, error? }` result.

None of these touch auth. So if the repro holds outside MCP, it's a
separate bug and should NOT block this PR. The PR's verification
already covered the data-layer via smoke, the render layer via
preview snapshots, and the loading state via hot-reload preview.

## Escape hatch for dev if the repro holds

Until the root cause is found, workaround for local dev is to
open an explicit fresh browser tab for each server-action test:
1. Sign in → save → session drops → close tab.
2. New tab, sign in → next test → close tab. Etc.

The core flows work — the session just doesn't survive a second
mutation in the same tab. One-shot tests still go through.
