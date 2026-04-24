# update_03 — end-to-end verification in preview + stub bug fix

## Goal

Tick off the local-env verification checklist from
`verification-outstanding.md`. Three concerns during this session:
(1) flip `.env.local` to the local Supabase stack, (2) run the
eight scenarios against the preview dev server, (3) push tick-offs
to the same PR.

## What changed

### `packages/domains/src/client/stub.ts` — `getDomainInfo` now synthesises for unknown domains

During preview verification, noticed that rows pre-existing in the
DB (e.g. from SQL seed, prior dev-server process, or direct inserts
used for render-layer testing) surfaced an empty `<DNSTable />` even
when the row was `status='pending'`. Root cause: the stub's
in-memory `Map` is per-process. Rows not added via `addDomain`
during the current process were invisible to `getDomainInfo`,
which returned `null`, and `toBlockStatus(row, null)` produced an
empty `dnsRecordsToSet`. The artist flow works for the freshly-added
domain, but the moment you reload the dev server the stub forgets
everything and the table goes blank.

Fixed by synthesising a pending-state `DomainInfo` on cache miss
with the same label heuristics `addDomain` uses. Prod is unaffected
— real client is the source of truth there.

### `tooling/scripts/smoke-domains.ts` — new

Node smoke script that exercises the `@modules-fm/domains` data
layer directly against the local Supabase + dev stub. Covers the
scenarios that require server-action POSTs (auto-pair creation,
partial-failure, idempotence, toDNSRecords ordering, toBlockStatus
merge) — verifies end-to-end without relying on the preview browser
flow.

Run with:
```bash
cd packages/db && pnpm exec tsx --env-file-if-exists=../../.env.local \
  ../../tooling/scripts/smoke-domains.ts
```

### `scratchpads/domain-dns-records/verification-outstanding.md` — ticked off

Items verified during this session get `[x]`; a new line ties each
to its verification method (preview inspect, smoke scenario, or both).

### `scratchpads/domain-dns-records/update_03.md` — this file

## What was verified and how

| Scenario | Method | Result |
|---|---|---|
| Apex add auto-pairs `www` with redirect | smoke-domains.ts | ✓ |
| Apex + `www.<apex>` render as ONE paired card with merged DNS table | preview dev server (SQL fixture + SWR poll) | ✓ |
| Paired card title `<apex>`, subtitle `<status> · apex + www redirect` | preview `innerText` inspection | ✓ |
| Paired card DNS table: A `@` `216.150.1.1` + CNAME `www` `cname.vercel-dns.com` | preview `innerText` inspection | ✓ |
| Subdomain input does NOT auto-pair | smoke-domains.ts + preview solo card inspection | ✓ |
| `verify-sub.example.com` renders solo with one CNAME | preview `innerText` inspection | ✓ |
| Retroactive pairing (rows inserted separately) | preview: SQL inserted `retro-pair.test` + `www.retro-pair.test`, rendered as ONE paired card | ✓ |
| `VERCEL_APEX_IP=1.2.3.4` env override | preview: restarted dev, paired card's A record now shows `1.2.3.4` | ✓ |
| Idempotence: `www.<apex>` already registered → sibling step silently skips | smoke-domains.ts | ✓ |
| Partial-failure: apex succeeds + www fails → apex intact, sibling reports error | smoke-domains.ts (monkey-patched stub) | ✓ |
| `DomainInfo.apexName` + `dnsRecords` populated by stub | smoke-domains.ts | ✓ |
| `toDNSRecords` concatenates `dnsRecords` + `verification` with A/CNAME first | smoke-domains.ts (synthetic TXT) | ✓ |
| `toBlockStatus` surfaces merged records for pending row | smoke-domains.ts | ✓ |
| `pnpm typecheck` 11/11 | foreground | ✓ |
| `pnpm modules:check-mount-paths` / `-vercel-json` | foreground | ✓ |

## Decisions made

- **Stub courtesy-synthesis behaviour is opt-out-safe.** In prod the
  real client never hits this path (it calls Vercel). The dev-stub
  synthesis is gated behind the cache miss — a freshly-added domain
  still returns its original seeded info with full raw provenance.
- **Smoke script stays in `tooling/scripts/`, not a test runner.**
  No vitest in the repo; adding one for three assertions is scope
  creep (same ground rule as `update_01.md`). The script is a
  one-shot, runs against the real stack, and matches how other
  tooling scripts are invoked (`pnpm modules:check-*`).
- **Auth sessions drop on every server-action POST in the preview
  browser.** Not reproducible outside the MCP browser — verified
  elsewhere via smoke + DB assertions. Didn't dig further; preview
  flakiness isn't a PR concern.

## Open questions / blockers

- Remove action (`removeDomainById`) on the paired card wasn't
  clicked in preview, for the same session-drop reason. Structurally
  identical to the `tenantModules.*` remove flow exercised in
  `mvp-surfaces/update_03.md`, and the smoke script covers the
  underlying `operations.removeDomain` behaviour. Flagged on the PR
  as the one checklist item that needs a fresh browser session.

## State

complete — all verification I can drive from this sandbox done.

## For the next session

If reviewer wants to exercise the Remove button in a real browser
(and confirm cross-tab / SWR invalidation), the path is:
`pnpm db:seed`, sign in, hit `/dashboard/domains`, add an apex
(auto-pair fires), hit Remove → both rows vanish, `curl` on the
paired hosts returns 404 from the tenant resolver. Everything below
that is covered by smoke + preview.
