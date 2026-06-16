# 07 — Open questions for the human

> Decisions needed before Slice 0 begins (several are sign-offs required by the
> "don't invent architecture" ground rule). Each has a **recommended default** so the
> plan is actionable on silence. Grouped by area; see [[05-platform-upgrades]] and
> [[06-roadmap-risks]] for context.

---

## A. Approach & sign-offs (gate Slice 0)

1. **Approve "all-in on modules"** over the Farrago-native plan (`farrago-app/scratchpads/membership/`)?
   *Default:* **Yes** — it's the only path that eliminates Webflow and yields reusable
   commerce modules; accept the higher upfront platform cost (Slice 0). See [[00-overview]] "Two roads".
2. **Sign off on two new shared packages — `packages/payments` and `packages/email`?**
   The "don't invent architecture" rule requires explicit approval. *Default:* **Yes**
   — both have ≥2 consumers (ticketing + membership) and `packages/email` is already in
   the documented design.
3. **Sign off on extending the module contract with `dependsOn`** (inter-module
   dependencies)? *Default:* **Yes** — it's the user-flagged "clear win" and unblocks
   ticketing→events, membership→ticketing.
4. **One workstream dir (`farrago-modules/`) or split per module** (`events/`,
   `ticketing/`, `memberships/`)? *Default:* **one dir** now; split if scope balloons.

## B. Payments / merchant model (gates Slice 0b schema)

5. **Merchant of record — per-tenant Stripe Connect, platform-as-MoR, or hybrid?**
   (User deferred — all three are designed for.) *Default/recommendation:* design
   `packages/payments` + `tenant_stripe_accounts` to support all three; **start Farrago
   on platform-as-MoR or Farrago's own account for speed, architect for per-tenant
   Connect** (the strategic end-state — legal simplicity + future artist merch/music
   sales). Confirm before the schema is built.
6. **Where do per-tenant Stripe credentials live** — build the documented `secrets`
   table `(tenantId, moduleSlug, key)` now, or stub a single platform account in dev and
   defer per-tenant secrets? *Default:* **build the `secrets` table** if going Connect;
   stub a single account first under the local-first rule.
7. **Membership billing specifics** — one monthly price or +annual/tiers? free trial?
   grace period on failed renewal? *Defaults:* **one monthly price**, **no trial v1**,
   **keep access through `past_due`** then revoke on `unpaid`/`canceled`.

## C. Webhooks / cron / `apps/web` (gates Slice 0d)

8. **Webhook + cron handlers: extend the route codegen to emit `route.ts` (keeps
   `apps/web` pristine) vs add one-time generic dispatcher routes to `apps/web`?**
   *Default:* **generic dispatcher routes (option B) for v1** (faster; already in the
   documented design), codegen-emitted `route.ts` (option A) as the cleaner long-term
   evolution. Either way, no per-module `apps/web` edits.
9. **Is editing `apps/web` for the generic webhook/cron dispatchers acceptable** as
   one-time platform plumbing? *Default:* **Yes** — it's generic infra, not per-module.

## D. Inter-module reads (gates Slice 0a)

10. **Cross-module data access: pragmatic direct Drizzle import within `packages/modules`
    (v1) vs a typed module-service / oRPC-self-call API (v2)?** *Default:* **v1 direct
    import, governed by the `dependsOn` declaration** (all modules ship in one package, so
    it works today), evolve to v2 if coupling grows.
11. **`dependsOn` enforcement at enable-time: cascade-enable the dependency, or refuse
    until it's enabled?** *Default:* **refuse with a clear error** (explicit is safer
    for a commerce stack); offer cascade as a convenience later.

## E. Identity & auth (gates Slices 0e + 5)

12. **Anonymous ticket buyers** — confirm tickets are keyed to **email + a signed token**
    (stream's share-link model, no account)? *Default:* **Yes** — lets ticketing ship
    before the member-identity layer.
13. **Member auth (Slice 5): where do member cookies live** — root-hosted login with
    cross-subdomain cookies, or a per-tenant member auth surface the microsite hosts?
    *Default:* **decide at Slice 5 via a spike**; lean to root-hosted login + cookies
    scoped to the tenant's custom domain. This is the biggest `apps/web`-touching decision.
14. **Are members Supabase Auth users** (shared `auth.users`, distinguished by a
    membership row, not `tenant_members`) **or a separate auth instance**? *Default:*
    **shared `auth.users`** — one GoTrue; distinguish member vs operator by table membership.
15. **Door-scanner auth** — real operator logins (`tenant_members` viewer) or a
    module-owned signed scanner cookie/PIN (Farrago's current pattern)? *Default:*
    **module-owned signed scanner session** (no operator accounts for door staff), with
    operator access as a fallback.

## F. Events & data (gates Slice 1)

16. **Confirm evolve `shows`→`events` in place** (rename slug/mount/table + migrate) vs
    a parallel module? *Default:* **evolve in place** (user's stated choice); verify no
    live tenant depends on `/shows` first.
17. **Should there be a `tenants.type` (artist|community|promoter)** to branch
    dashboard/default-modules, or keep tenant kind purely cosmetic? *Default:* **purely
    cosmetic for now** (no schema change); add `type` only if behaviour must branch.
18. **RLS on the new money/PII tables** — add real RLS now, or accept app-only scoping
    (current platform reality)? *Default:* **add RLS** for ticketing/membership tables
    given they hold orders/PII/subscriptions.

---

## Decision checklist (quick approve)

- [ ] Approach: **all-in on modules** (A1); add `packages/payments` + `packages/email` (A2); add `dependsOn` (A3)
- [ ] Merchant model chosen / "architect for Connect, start on platform account" (B5–B6)
- [ ] Billing: one monthly price, no trial v1, grace through `past_due` (B7)
- [ ] Webhook/cron: generic dispatcher routes v1; `apps/web` edit approved (C8–C9)
- [ ] Cross-module reads: v1 direct import, `dependsOn` refuses-until-enabled (D10–D11)
- [ ] Tickets keyed to email + signed token (E12); scanner = signed module session (E15)
- [ ] Member identity (Slice 5): shared `auth.users`; cookie strategy spiked before build (E13–E14)
- [ ] Evolve `shows`→`events` confirmed (F16); RLS on new money tables (F18)
