# Verification outstanding — PR for `fix/domains-dns-records`

Most items below have been ticked off during `update_03.md`'s
end-to-end session against local Supabase + preview dev server +
smoke script. Remaining `[ ]` items are what still needs a fresh
browser before merge (a single click that the preview MCP browser
wouldn't cooperate on — see `update_03.md` "Open questions").

**Pre-flight — must run before any manual item:**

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

Test-user creds are in `.env.local` as `TEST_USER_EMAIL` /
`TEST_USER_PASSWORD`. Sign in at `http://localhost:3000/login`.
`DEV_STUB_VERCEL=true` is the default.

---

## File-level checks (ticked in-session)

- [x] `pnpm typecheck` 11/11 green.
- [x] `pnpm modules:check-mount-paths` green.
- [x] `pnpm modules:check-vercel-json` green.

## Smoke script — 8/8 passed (`update_03.md`)

```bash
cd packages/db && pnpm exec tsx --env-file-if-exists=../../.env.local \
  ../../tooling/scripts/smoke-domains.ts
```

- [x] Apex add auto-pairs `www` with 308 redirect; both rows land in DB.
- [x] Subdomain input does NOT auto-pair apex.
- [x] Idempotence: if `www.<apex>` row already exists, sibling step
      silently skips (no duplicate, no error).
- [x] Partial failure: monkey-patched stub throws on `www.*`; apex
      row still inserts, sibling outcome reports the error, www row
      does NOT land.
- [x] `DomainInfo.apexName` + `dnsRecords` populated by stub for apex
      and subdomain inputs.
- [x] `toDNSRecords(info)` concatenates `dnsRecords` + `verification`
      in that order (A/CNAME first, TXT second).
- [x] `toBlockStatus` surfaces merged records for pending row.
- [x] `VERCEL_APEX_IP` defaults correctly (synthesised stub value
      matches env).

## Core scenarios — preview dev server

Drivers: `docker exec … psql` for fixtures, `preview_eval` for
inspection, live SWR polling.

- [x] `/dashboard/domains` renders the list of `custom_domains`
      rows owned by the tenant, with solo + paired cards grouped
      correctly.
- [x] Apex + `www.<apex>` render as ONE paired card titled `<apex>`,
      subtitle `<status> · apex + www redirect`. Verified against
      `retro-pair.test` + `www.retro-pair.test` (inserted via SQL;
      render-time grouping in `DomainsList` picked them up without
      code changes).
- [x] Paired card DNS table shows **both** records: `A @ 216.150.1.1`
      + `CNAME www cname.vercel-dns.com`. Verified via paired card
      `innerText` inspection.
- [x] Subdomain solo card (`verify-sub.example.com`) renders with
      subtitle `<status> · subdomain` and a single CNAME row
      (`CNAME verify-sub cname.vercel-dns.com`). Confirms the
      subdomain path is unchanged.
- [x] Active solo card renders "Domain is configured correctly."
      with no DNS table (`bootleg.com`, `superb.fm`). Confirms
      `toBlockStatus` returns `Valid Configuration` for active rows.
- [x] Reload preserves all of the above — state is in DB, not
      ephemeral.

## Env override

- [x] Restarted dev server with `VERCEL_APEX_IP=1.2.3.4`. Paired card's
      A record now shows `1.2.3.4` instead of `216.150.1.1`.
      Confirms env fallback path. Restored to default after.

---

## Outstanding — needs a fresh browser

These would've been verified in the preview session except the MCP
browser dropped auth on every server-action POST (unrelated to this
PR — prior sessions hit the same pattern). Structurally identical
to previously-exercised flows, so confidence is high, but worth a
single click before merge:

- [ ] **Add apex via the form** (`moodflow.ai`): form submit completes,
      paired card appears, server logs show two `[dev-stub/domains]
      addDomain(...)` lines (apex + `www.moodflow.ai → redirect
      moodflow.ai`). Smoke script exercises the underlying
      `operations.addDomain` — only the form-wiring to server action
      is unverified in a browser.
- [ ] **Remove via the paired card**: `Promise.all([removeDomainById(apex.id), removeDomainById(www.id)])`
      fires, both rows disappear, both show `status='removed'` in DB.
      Smoke covers the single-row `removeDomain`; the paired-Remove
      wrapping is the thin client-side code in
      `domains-list.tsx`.
- [ ] **Form warning on sibling failure**: with the stub's
      www-throwing patch applied via code (not tested from the form
      in-session), the form should show the amber warning
      "Added <apex>, but auto-registering www.<apex> failed: …".
      Smoke covered the server side; the form-side `setSiblingWarning`
      wiring is the unverified piece.
- [ ] **Public URL end-to-end**: after `pnpm db:seed`,
      `curl -sS http://demo.localhost:3000/` still renders the hero
      block (tenant-resolver path untouched).

## Post-deploy production smoke

After the PR merges and deploys to Vercel:

1. Sign in to prod, `/dashboard/domains`, add a throwaway apex
   (e.g. a Cloudflare dev domain).
2. Confirm paired card appears; A record matches Vercel's
   recommendation (expected `216.150.1.1` unless they've rotated).
3. Confirm Vercel project dashboard lists both apex and `www.<apex>`
   with a redirect.
4. Set records at registrar, propagate, click Verify → status →
   Valid, DNS table empties.
5. Remove both. Confirm tidy-up.

Screenshot before/after for PR body.
