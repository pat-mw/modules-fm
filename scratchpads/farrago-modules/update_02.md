# update_02 — grill session: design locked

> ⚠️ **The agreed design now lives in [`DECISIONS.md`](./DECISIONS.md) — read that FIRST,
> every session.** This update is just the session log. `DECISIONS.md` supersedes any
> conflicting recommendation in `update_01.md` or the `00-`–`07-*.md` proposal docs.

## Goal

Ground in the `farrago-modules` proposal (verify load-bearing claims against code), then
`/grill-me` to pressure-test it before committing to Slice 0. No code/schema/deploys.

## What happened

- **Grounded + verified** the load-bearing claims firsthand (all CONFIRMED): oRPC ladder
  (`procedures.ts`), `publicTenantProcedure` Host-resolved & read-only, no anon-write tier;
  microsite layout deliberately auth-free (`s/[host]/layout.tsx:36-37`) + middleware blocks
  `/login` on tenant hosts & refreshes only on root; no `dependsOn` anywhere; webhook/cron
  route handlers absent (`api/modules`, `api/cron` don't exist) though types/cron-codegen
  exist; no `packages/payments`/`packages/email`; no stripe/qr/pdf libs; registry =
  `{hero,links,shows,stream}`; mounts `/music,/share,/shows`; `shows` carries only
  `ticketUrl`; `shows` IS seeded for the demo tenant; module-slug FKs have no `ON UPDATE
  CASCADE`.
- **Ran `/grill-me`** (~16 structured questions). Output = a locked design with **6 changes
  vs the proposal, 3 flaws caught, 1 new workstream**, plus confirmations.

## Decisions made (full detail + rationale in [`DECISIONS.md`](./DECISIONS.md))

Headlines only:
- **Merchant model:** Connect **Standard** day one (not hybrid platform-as-MoR);
  `tenant_stripe_accounts.account_type`; **secrets table dropped**.
- **Cross-module reads:** **v2 typed service API now** (not v1 direct import).
- **dependsOn:** **cascade-with-confirmation** on enable (transitive); **refuse** on
  disable; graph read from `modules.capabilities` JSONB.
- **Webhook/cron:** **Option B generic dispatcher now**, A only if it rots.
- **Mint:** **sync-persist + inline-deliver + cron-fallback** (cron consumer built now).
- **events:** **clean new module + `git rm` shows** (not evolve-in-place) — kills R8 + the
  drizzle drop+recreate data-loss trap.
- **Member auth:** **per-tenant login on the tenant host** (root-hosted cross-subdomain
  cookies are impossible across `events.farrago.club` ≠ `modules.fm`); shared `auth.users`
  + membership row.
- **Rate-limiting:** **Vercel edge (BotID+WAF) + app idempotency** (no token-bucket).
- **RLS:** **deferred entirely**; hard gate before real money.
- **Scanner:** module-owned signed scanner session.
- **Memberships:** flexible/extensible (tiers + entitlements as data + membership service)
  but **hard-gate v1**; one monthly price, no trial, grace through `past_due`, free QR/event.
- **NEW Slice 7:** platform→tenant billing (per-tenant platform subscriptions + multi-tenant
  "label" tier) — deferred.
- **Approach:** all-in on modules confirmed on a **platform-thesis** basis (modules.fm *is*
  the product; no hard deadline). **Strict foundations-first; whole workstream = one unit;
  big-bang prod ship after build+validate+test.**

## Three flaws caught (would have bitten in implementation)

1. **Cookie cross-domain impossibility** — proposal's recommended member-auth cookie
   strategy can't work for a custom-domain tenant.
2. **RLS security theater** — RLS on money tables does nothing under the service-role pool.
3. **drizzle-kit drop+recreate** — naive `shows`→`events` rename would silently lose data.

## Open questions / blockers

- Lower-stakes items still open are listed in `DECISIONS.md` §4 (`/t/[token]` TTL/single-use,
  events/guestlist/holds detail, dev-stub shapes, Slice 7 design).
- Pre-build verifications in `DECISIONS.md` §3 (Vercel BotID-on-POST, Stripe Connect Standard
  specifics, RLS pre-launch gate, bucket SQL = prod schema → flag for human).

## State

`complete` — design locked; ready to start **Slice 0a**. No code written this session.
Files added: `DECISIONS.md`, `update_02.md`; pointer banners added to `update_01.md` +
`README.md`.

## For the next session

Read [`DECISIONS.md`](./DECISIONS.md) first (it overrides the proposal docs), then this
update. Begin implementation at **Slice 0a (inter-module deps)** per the revised slice plan
in `DECISIONS.md` §2. Treat the proposal docs (`00-`–`07-*.md`, `index.html`) as background
that is now partly superseded — when they conflict with `DECISIONS.md`, `DECISIONS.md` wins
and the doc should be corrected.
