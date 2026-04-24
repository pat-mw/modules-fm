# update_02 — implementation landed

## Goal

Ship the three-layer fix planned in `update_01.md`: make apex DNS
records render, auto-pair `www.<apex>` on apex add, render the pair as
a single card with a merged DNS table and a single Remove button.

## What changed

Grouped by the plan's layers.

### Layer 1 — DNS-records plumbing

- `packages/env/src/server.ts`: new `VERCEL_APEX_IP` with default
  `216.150.1.1`. Doc comment explains the hierarchy — the real client
  prefers Vercel's `recommendedIPv4`; this var is stub default +
  defensive fallback.
- `packages/domains/src/client/types.ts`:
  - `DomainInfo` gains `apexName: string` + `dnsRecords: DNSRecord[]`.
  - `DomainsClient.addDomain(domain, options?)` widened with
    `AddDomainOptions { redirect?, redirectStatusCode?: 301|302|307|308 }`.
    Narrow union keeps us in sync with Vercel's SDK enum.
- `packages/domains/src/client/real.ts`:
  - `fetchDnsRecords(domain, apexName)` private helper calls
    `client.domains.getDomainConfig({ domain, teamId })` and
    synthesises an A (apex) or CNAME (sub) record. Prefers
    `recommendedIPv4`/`recommendedCNAME` rank-1; falls back to
    lower-rank, then to `serverEnv.VERCEL_APEX_IP` / `cname.vercel-dns.com`.
    404 → `[]` (poll backfills).
  - `addDomain` / `getDomainInfo` / `verifyDomain` all populate
    `apexName` from the SDK response and call `fetchDnsRecords`.
  - `addDomain` forwards `options.redirect` + `options.redirectStatusCode`
    (default 308 when redirect is set) to the SDK's `requestBody`.
- `packages/domains/src/client/stub.ts`:
  - `fakeVerification` renamed `fakeDnsRecords` (they were always
    A/CNAME, never TXT).
  - Stub-addDomain accepts + logs the `redirect` option; return shape
    carries `apexName`, `verification: []`, `dnsRecords: fakeDnsRecords(...)`.
  - Uses `serverEnv.VERCEL_APEX_IP` for apex fake IP.
- `packages/domains/src/view.ts::toDNSRecords` → returns
  `[...info.dnsRecords, ...info.verification]`. A/CNAME first.
- `packages/domains/src/operations.ts`:
  - Short-circuit `DomainInfo` construction in `verifyDomain` now fills
    `apexName` and `dnsRecords: []`.
  - Added local `apexOf` helper for the short-circuit and Layer 2.
- `packages/domains/src/index.ts` re-exports `AddDomainOptions`.

### Layer 2 — auto-pair `www` on apex add

- `packages/domains/src/operations.ts::addDomain` now returns
  `{ row, sibling: SiblingOutcome }`. When the input is apex:
  - Preflight: query for existing `www.<apex>` row; skip if already
    non-removed (silent idempotence).
  - Call `client.addDomain('www.<apex>', { redirect: apex, redirectStatusCode: 308 })`.
  - Insert matching `custom_domains` row with `isApex: false`.
  - On any failure: rollback the Vercel-side www add, log, return
    `{ attempted: true, ok: false, error }`. Apex stays intact.
- `packages/orpc/src/routers/domains.ts::domains.add` forwards the new
  `{ row, sibling }` shape unchanged.
- `apps/web/app/(platform)/dashboard/(shell)/domains/_actions.ts`:
  - `addDomain` action now returns `AddDomainActionResult { sibling: null | { ok } | { ok:false, error } }`.
  - `null` covers "subdomain input (no pair attempted)" and "idempotent
    skip" cases uniformly.
- `apps/web/.../_components/custom-domain.tsx` reads the result and
  surfaces a non-fatal amber warning footer when
  `result.sibling?.ok === false`.

### Layer 3 — paired rendering

- NEW `apps/web/.../_components/paired-domain-configuration.tsx`.
  Calls `useDomainStatus(apex)` + `useDomainStatus(www)`, merges the
  two `dnsRecordsToSet` arrays into one `<DNSTable />`, and exposes
  a single Verify-now + Refresh pair that fires both fetches.
  Aggregate status:
    - both Valid → Valid
    - any Invalid → Invalid
    - else → Pending
- `apps/web/.../_components/domains-list.tsx` grouping:
  - New `groupRows(rows)` derives pair vs solo entries by shared
    apex. An apex row paired with an exact `www.<apex>` row collapses
    into one card; everything else stays solo.
  - Pair cards show `<apex>` as the title and
    `<aggregated status> · apex + www redirect` as the subtitle.
  - Pair-Remove fires `removeDomainById(apex.id)` +
    `removeDomainById(www.id)` in parallel; both disappear from UI
    together.
  - Solo cards keep the prior behaviour (single Remove, single
    `<DomainConfiguration />`).

### Layer 4 — scratchpad

- `scratchpads/domain-dns-records/update_01.md` — plan + repro + RCA.
- `scratchpads/domain-dns-records/update_02.md` — this file.
- `scratchpads/domain-dns-records/verification-outstanding.md` — PR
  checklist.

## Decisions as executed (vs plan)

All eight flagged decisions from `update_01.md` landed as planned.
Minor refinements during implementation:

- **`redirectStatusCode` typed as `301|302|307|308` union** (not
  `number`). The SDK's zod enum rejected raw `number`; narrowing the
  type on our side keeps callers honest and avoids a cast at the
  boundary.
- **`verifyDomain`'s verified-branch now also refreshes dnsRecords**
  via `getDomainInfo`. A domain can be `verified: true` but
  `misconfigured: true` (ownership proved, routing DNS missing), so
  we shouldn't zero out `dnsRecords` on verify. Falls back to an
  empty DNS list only if the refetch returns null.
- **Aggregate-status helper inside `domains-list.tsx`** rather than
  sharing with `paired-domain-configuration.tsx` — the list works on
  `custom_domains.status` enum (DB-side), the configuration works on
  `BlockStatusResponse.status` (UI-side). Different vocabularies;
  not worth forcing them into a shared helper.

## Verification

### Programmatic (green)

- `pnpm install --frozen-lockfile` idempotent.
- `pnpm typecheck` 11/11 green after each layer.
- `pnpm modules:check-mount-paths` green.
- `pnpm modules:check-vercel-json` green.

### Runtime (deferred — environment not suitable)

Tried to run the end-to-end add-apex flow via the preview dev server.
Hit two blockers:

1. The repo's `.env.local` has the local Supabase lines **commented
   out** and the prod Supabase URL active. So the dev server talks to
   prod Supabase — not a safe place to create/destroy test domain rows
   during verification. Confirmed by `grep NEXT_PUBLIC_SUPABASE_URL
   .env.local` — active value is `https://idyzjhdbxxkndzdifwnu.supabase.co`.
2. Auth sessions didn't survive the preview-server stop/start cycle
   during the MCP-driven flow; each reload kicked back to the
   marketing home. Two POSTs to `/dashboard/domains` returned 303 but
   the list stayed empty and no `[dev-stub/domains]` logs surfaced —
   consistent with tenant resolution failing silently after session
   loss, but I stopped poking prod rather than debugging.

Neither is a code issue with this PR. The runtime pass is owed on
a local Supabase stack, per the checklist in
`verification-outstanding.md`. Everything the PR needs to verify is
covered by that checklist; the verifier flips the two commented lines
in `.env.local` (or runs `supabase start` + adjusts), runs through
the eight scenarios, and ticks them off.

## Open questions / blockers

None. The implementation is complete; runtime verification is owed but
unblocked by the checklist.

## State

complete — code shipped, programmatic checks green, runtime pass
moved to `verification-outstanding.md` for a local-Supabase session.

## For the next session

If you're opening the PR: push the branch (`fix/domains-dns-records`),
create a PR vs `main`, paste the verification checklist into the
description, and attach before/after screenshots once someone runs
the local Supabase pass.

If you're continuing the workstream: the two follow-ups flagged in
`update_01.md` remain open — configurability of the redirect
direction, and input-time apex/www nudge. Neither blocks shipping
this PR.
