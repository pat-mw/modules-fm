# update_01 — plan + repro + root cause

## Goal

Two user-visible bugs on `/dashboard/domains`, fixed in one PR because
they share the same data layer:

1. **DNS records don't render for apex domains.** Adding `moodflow.ai`
   shows `PENDING · APEX` but the `<DNSTable />` renders "No DNS
   records to display". Artists get no actionable instructions.
2. **Adding an apex doesn't auto-register `www`.** Vercel's own
   dashboard does this silently (apex + `www.<apex>` with redirect);
   we don't, and when both rows exist the UI doesn't visually link
   them either.

Outcome: artist types `moodflow.ai` → one paired card in the list
showing BOTH records in one `<DNSTable />`:

| Type  | Name | Value                   |
|-------|------|-------------------------|
| A     | @    | 216.150.1.1 (Vercel-recommended) |
| CNAME | www  | cname.vercel-dns.com    |

Plus any TXT ownership challenges, kept intact.

## Entry state

- Branch `fix/domains-dns-records`, fresh off `main` (24ef73c + two
  doc commits pulled in as 00cfcc5).
- Pre-flight: `pnpm install --frozen-lockfile` idempotent,
  `pnpm typecheck` 11/11 green, both `modules:check-mount-paths` and
  `modules:check-vercel-json` green.
- Workstream directory `scratchpads/domain-dns-records/` new — this
  is standalone from `mvp-surfaces/`.

## Repro (entry)

1. Sign in at `http://localhost:3000/login`.
2. Navigate to `/dashboard/domains`.
3. Type `moodflow.ai` → Save.
4. Row appears `PENDING · APEX`. Click in — `<DNSTable />` renders
   "No DNS records to display" even after Refresh. Vercel's own
   project dashboard for the same domain lists
   `A @ 216.150.1.1` (with `76.76.21.21` noted as legacy).

## Root cause

`packages/domains/src/client/real.ts` (`addDomain` / `getDomainInfo`)
only reads `res.verification` from
`client.projects.getProjectDomain(...)`. That field carries **TXT
ownership challenges only**, and is typically empty for apex domains
that need plain A-record pointing.

The DNS-pointing records (A / CNAME) come from a different endpoint:
`client.domains.getDomainConfig({ domain, teamId })`, which returns
`{ configuredBy, misconfigured, recommendedIPv4: [{ rank, value[] }],
recommendedCNAME: [{ rank, value }], acceptedChallenges }`.

Because Vercel tells us the recommended IP/CNAME verbatim, the real
client should **read from `getDomainConfig` directly** — no hardcoded
constant that can go stale. The env var (`VERCEL_APEX_IP`, default
`216.150.1.1`) is the dev-stub value and a defensive fallback if
`recommendedIPv4` is ever missing.

## Plan (four layers)

Full plan lives at `/Users/patmw/.claude/plans/proud-hopping-hartmanis.md`.
Summary:

### Layer 1 — DNS-records plumbing
- `packages/env/src/server.ts` — add `VERCEL_APEX_IP` (default `216.150.1.1`).
- `packages/domains/src/client/types.ts` — widen `DomainInfo` with
  `apexName: string` + `dnsRecords: DNSRecord[]`; widen
  `DomainsClient.addDomain(domain, options?)`.
- `packages/domains/src/client/real.ts` — second fetch to
  `domains.getDomainConfig`; synthesize A/CNAME with env fallback;
  optional `redirect` pass-through.
- `packages/domains/src/client/stub.ts` — populate `dnsRecords` +
  `apexName`; accept + log `redirect` option; env-var apex IP default.
- `packages/domains/src/view.ts` — `toDNSRecords` returns
  `[...dnsRecords, ...verification]`.

### Layer 2 — auto-pair `www` on apex add
- `packages/domains/src/operations.ts::addDomain` — after apex
  insert, attempt to add `www.<apex>` with `redirect: apex`,
  `redirectStatusCode: 308`. Wrapped in its own try/catch. Returns
  `{ row, sibling: { ok, error?, row? } }`.
- `packages/orpc/src/routers/domains.ts` — forward new return shape.
- `apps/web/.../_actions.ts::addDomain` — widen return.
- `apps/web/.../_components/custom-domain.tsx` — surface
  sibling-failed warning inline.

### Layer 3 — paired rendering
- New `paired-domain-configuration.tsx` — calls `useDomainStatus`
  twice, merges `dnsRecordsToSet`, aggregates status.
- `domains-list.tsx` — group by computed `apexName`. Paired groups
  render ONE card titled `<apex>` with `WITH WWW REDIRECT` subtitle
  and paired Remove (removes both rows). Solo groups render as today.

### Layer 4 — scratchpad + PR hygiene
- This file now.
- `update_02.md` post-impl.
- `verification-outstanding.md` for the PR checklist.

## Decisions (flagged inline, from plan)

1. Only apex input auto-pairs www. `www.x` typed directly does NOT
   auto-add apex (apex ownership implies www; reverse is not true).
2. Redirect direction: `www.<apex>` → `<apex>`, HTTP 308. Apex is
   canonical. Configurability is a follow-up.
3. Pairing is derived at render time (shared `apexName`), not stored.
   Schema unchanged; retro-pairs automatically.
4. Paired Remove removes both rows (single button, no split).
5. Partial failure: if apex add succeeds but www fails, keep the apex,
   surface a warning. Don't roll back.
6. Idempotence: if `www.<apex>` row already exists, silent skip.
7. `VERCEL_APEX_IP` env var with default means
   `DEV_STUB_VERCEL=true` needs no new env.
8. No unit test framework introduced. Monorepo has no vitest/jest
   today. Verify via typecheck + drift + runtime + post-deploy.

## Open questions / blockers

- None pre-implementation.
- Configurability of the redirect direction and input-time
  apex/www nudge are out of scope; listed as follow-ups.

## State

in progress — plan written. Layer 1 next.

## For the next session

Read this file + the plan at
`/Users/patmw/.claude/plans/proud-hopping-hartmanis.md`. If
`update_02.md` exists, read that too — it records what actually
shipped. Pre-flight: `supabase status || supabase start`,
`pnpm install --frozen-lockfile`, `pnpm typecheck` (11/11),
`pnpm modules:check-mount-paths && pnpm modules:check-vercel-json`.
