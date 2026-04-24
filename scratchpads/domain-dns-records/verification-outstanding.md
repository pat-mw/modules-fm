# Verification outstanding — PR for `fix/domains-dns-records`

What still needs to be run on a proper local Supabase stack before
merging. File-level checks (typecheck, drift, and source compiles)
ran in-session and are green.

**Pre-flight — must run before the checklist below:**

```bash
# from repo root
cd /Users/patmw/dev/modules-fm
```

The repo's `.env.local` currently points at PROD Supabase (local
lines commented out). Flip them before testing:

```diff
- # NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
+ NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
- NEXT_PUBLIC_SUPABASE_URL=https://idyzjhdbxxkndzdifwnu.supabase.co
+ # NEXT_PUBLIC_SUPABASE_URL=https://idyzjhdbxxkndzdifwnu.supabase.co
```

And the matching `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
`SUPABASE_SECRET_KEY` pairs. Then:

```bash
supabase status || supabase start             # Docker must be running
pnpm install --frozen-lockfile                # idempotent
pnpm typecheck                                # expect 11/11 green
pnpm modules:check-mount-paths                # green
pnpm modules:check-vercel-json                # green
pnpm db:seed                                  # dev user + demo tenant + hero
pnpm dev                                      # apps/web on :3000
```

The dev user credentials are in `.env.local` as `TEST_USER_EMAIL` /
`TEST_USER_PASSWORD` — sign in at `http://localhost:3000/login`.
`DEV_STUB_VERCEL=true` should already be set; it's what the stub
codepath relies on.

File-level checks already in-session:

- [x] `pnpm typecheck` 11/11 green.
- [x] `pnpm modules:check-mount-paths` green.
- [x] `pnpm modules:check-vercel-json` green.

---

## Core scenarios — DNS records + auto-pair

- [ ] Sign in → `/dashboard/domains` → list shows "No custom domains
      yet." Form is empty.
- [ ] Type `moodflow.ai` → Save. Form shows no error, no sibling
      warning. `Your domains` now shows ONE card titled `moodflow.ai`
      with subtitle `pending · apex + www redirect`. The expanded
      DNS table shows **two rows**:

      | Type  | Name | Value                |
      |-------|------|----------------------|
      | A     | @    | 216.150.1.1          |
      | CNAME | www  | cname.vercel-dns.com |

      Server logs should contain two `[dev-stub/domains] addDomain(...)`
      lines — one for `moodflow.ai`, one for
      `www.moodflow.ai → redirect moodflow.ai`.
- [ ] Reload the page. Paired card persists, DNS records still
      present. Confirms the pairing is derived from DB state, not
      transient UI state.
- [ ] Click **Remove** on the paired card. Both rows disappear.
      Re-check in Supabase Studio (`select * from custom_domains`) —
      both rows now `status='removed'` (soft delete).
- [ ] Type `artist.example.com` → Save. Form shows no sibling
      warning (subdomain input, no auto-pair). Solo card appears.
      DNS table shows ONE row: `CNAME artist cname.vercel-dns.com`.
      Confirms subdomain path is unchanged.
- [ ] Type `www.artist.example.com` → Save. A second solo card
      appears (NOT paired with the earlier `artist.example.com` —
      `www.artist.example.com` is a sub, not a www-of-apex). Confirms
      apex-pair logic only triggers on literal apex input.
- [ ] Remove both remaining solo cards.

## Render-time pairing (retroactive)

- [ ] With an empty list, manually insert two rows via Supabase
      Studio (or `psql`), same tenant: `foo.com` (isApex=true,
      status=pending) and `www.foo.com` (isApex=false, status=pending).
- [ ] Reload `/dashboard/domains` — the two rows should render as a
      SINGLE paired card. Confirms pairing is derived at render-time,
      independent of how the rows were added.
- [ ] Remove via the paired card. Both soft-deleted.

## Env fallback

- [ ] Add to `.env.local`: `VERCEL_APEX_IP=1.2.3.4`. Restart
      `pnpm dev`. Add `apex-env-test.com`. DNS table shows
      `A @ 1.2.3.4`. Remove and unset the env var before continuing.

## Partial-failure (sibling add fails)

- [ ] Temporarily patch the stub `addDomain` in
      `packages/domains/src/client/stub.ts` to throw when the domain
      starts with `www.`:

      ```ts
      async addDomain(domain, options) {
        if (domain.startsWith('www.')) throw new Error('simulated www failure');
        // … rest unchanged
      }
      ```

- [ ] Add `apex-partial-fail.com`. Expect:
      - Solo card for `apex-partial-fail.com` appears (apex survived).
      - An amber warning footer under the add-form reading
        `Added apex-partial-fail.com, but auto-registering www.apex-partial-fail.com failed: simulated www failure. You can add it manually.`
      - Server log shows `[domains] sibling addDomain(www.apex-partial-fail.com) failed after apex(apex-partial-fail.com) success: simulated www failure`.
- [ ] Revert the stub patch. Remove the test row.

## Idempotence

- [ ] Add `idempot-test.com` (apex + www auto-paired).
- [ ] Try to add `www.idempot-test.com` via the form. Expect: no new
      row appears (apex already owned the www sibling); the oRPC
      "DomainsAlreadyRegisteredError" surfaces as the form error
      message ("Domain already registered: www.idempot-test.com").
      Confirms we catch the preflight-existing-row case.
- [ ] Remove.

## Public-URL end-to-end

Not testable with the stub alone (domain won't actually route in
local dev), but sanity-check nothing regressed:

- [ ] `curl -sS http://demo.localhost:3000/` still renders the hero
      block — tenant-resolver path untouched.

## Known limitations (not bugs)

- The Vercel dev stub doesn't enforce the real `.ai` TLD or any public
  suffix logic, so `looksApex`'s "exactly two labels" heuristic is
  what drives apex-ness in dev. The real client uses Vercel's
  `apexName` response, which handles multi-label TLDs correctly.
- `redirect` behaviour is not visually observable in dev (the stub
  just logs it); in prod it's enforced by Vercel's edge.
- Radix hydration ID mismatch warnings persist (pre-existing, flagged
  in `mvp-surfaces/update_08.md`). Not caused by this PR.

## Post-deploy production smoke

After the PR merges and deploys to Vercel, run the owner of the PR
(or a trusted volunteer) through:

1. Sign in to prod, navigate to `/dashboard/domains`.
2. Add a throwaway apex domain you control (Cloudflare dev domain or
   similar).
3. Confirm a paired card appears with the A record Vercel recommends
   (should match `216.150.1.1` unless Vercel changed it since).
4. Confirm the matching `www.<apex>` row is registered on the Vercel
   project dashboard with `redirect: <apex>`.
5. Set the A + CNAME at the registrar, wait for propagation, click
   Verify. Expect status → Valid, DNS table empties.
6. Remove. Confirm both rows clean up.

Screenshot the before/after for the PR description.
