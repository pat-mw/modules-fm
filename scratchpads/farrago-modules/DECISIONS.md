# DECISIONS — farrago-modules (CANONICAL, READ FIRST EVERY SESSION)

> **This file is the source of truth for the agreed design.** It supersedes any
> conflicting recommendation in `update_01.md` or `00-`–`07-*.md` (those were the
> *proposal*; this is what we *decided* after grilling). If a design doc and this file
> disagree, **this file wins** — and you should fix the doc.
>
> Decisions locked in the **grill session of 2026-06-16** (see [`update_02.md`](./update_02.md)).
> **Status: design locked, not started. No code, no schema, no deploys yet.**
> Shipping model (locked): **strict foundations-first; the whole workstream is ONE unit;
> nothing goes to production until everything is built, validated, and tested (big-bang).**

---

## 0. The frame

- **All-in on modules — CONFIRMED**, justified on **platform-thesis grounds**:
  *modules.fm itself is the product*; Farrago is the forcing function / first tenant, not
  the sole justification. There is **no hard deadline** → the large upfront platform
  ("Slice 0") investment is a deliberate, accepted cost. Reuse is strategic/definitional,
  **not** a specific named second tenant. (This consciously overrides the YAGNI reading of
  `monorepo.mdx:671`.)
- **Build = three modules** (`events`, `ticketing`, `memberships`) + platform foundations,
  with Farrago a **tenant on the custom domain `events.farrago.club`**.

---

## 1. Locked decisions (and what CHANGED vs the proposal)

Legend: 🔁 = changed from the proposal · ✅ = confirmed proposal default · ➕ = new.

### Payments & merchant model
- 🔁 **Merchant of record = per-tenant Stripe Connect *Standard*, from day one.**
  (Proposal recommended a *hybrid platform-as-MoR* launch — rejected.) Rationale: £0 per
  connected account/month (the ~£2/mo active-account fee is **Express/Custom only**),
  tenant owns liability/refunds/chargebacks/tax (legal cleanliness), Farrago already has a
  Stripe account to OAuth-connect. modules.fm earns via a **Stripe application fee** (a %
  cut) on each charge.
- ✅ **`tenant_stripe_accounts`** core table — but design it migration-ready:
  carry an **`account_type`** column and store enough that flipping a tenant to **Express**
  later is a *re-onboard, not a schema rewrite*. `createCheckoutSession` takes the
  **connected-account context as a parameter** so charge-type/flow can change later.
- 🔁 **DROP the `secrets` table from Slice 0b.** Standard via OAuth stores the *connected
  account id* (used with the platform key + `Stripe-Account` context), **not** a tenant
  secret key — so the documented secrets table is **not needed** for Stripe. (Re-introduce
  only if a genuine tenant-supplied third-party key appears later.)
- **What you lose with Standard (accepted):** white-label payout UX (tenants manage
  payouts in *Stripe's* dashboard, not ours) and centralized multi-account management.
  These bite the **future "music label managing multiple tenants" premium feature**, which
  is more naturally Express + embedded components → that feature may trigger a
  Standard→Express migration (kept cheap by `account_type`).

### Platform monetization (➕ NEW, deferred)
- ➕ **Platform→tenant billing is a brand-new axis the proposal didn't cover** (modules.fm
  charging tenants, distinct from tenant→fan ticketing/membership billing).
  - **Now:** application fee on Connect Standard funds the platform. No platform-billing
    system built.
  - **Later — call it Slice 7:** optional, **per-tenant-configurable platform
    subscriptions**, plus a **multi-tenant "label" premium tier**. Deferred; design the
    payments/account layer so it can slot in.

### Inter-module dependencies (Slice 0a)
- 🔁 **Cross-module reads = v2 *typed service API* now** (proposal recommended v1 direct
  Drizzle import). Each module exposes a curated `*/server/services.ts` (e.g.
  `events.getEventById(tenantId, id)` returning typed DTOs, tenant-scoped internally);
  consumers import **that stable surface, never another module's `schema.ts`**. Upholds the
  `architecture.mdx:615` "no cross-module table refs" rule.
- 🔁 **Enable enforcement = cascade-WITH-CONFIRMATION** (proposal recommended
  refuse-for-v1). `tenantModules.enable` computes the **transitive** missing-dependency
  closure (memberships→ticketing→events = 2 hops), returns "needs confirmation + full set"
  when unconfirmed, then enables the whole set in one transaction on confirm. The
  `/dashboard/modules` enable button becomes dependency-aware → a **generic `apps/web`
  edit** (3rd ledger entry; platform flow, not per-module).
- 🔁 **Disable enforcement = REFUSE if dependents enabled** ("disable ticketing first").
  Deliberate asymmetry: generous on enable (offer to bring deps up), conservative on
  disable (force deliberate unwind).
- ✅ Enable/disable enforcement lives in `packages/orpc` and reads the dependency graph
  from the **`modules.capabilities` JSONB** column (because `packages/orpc` cannot import
  `packages/modules` without closing a dep cycle). The service API (module→module,
  in-package) is a *separate* concern from enforcement (orpc→catalog row).
- ✅ Add `dependsOn` to `ModuleCapabilities` + `Manifest` (bare slugs, v1); sync-time
  existence + **acyclic** (DFS) validation as a CI drift check.
- ➕ **Soft/optional dependency flavor** (enhance-if-present, no refuse) is **deferred** —
  needed only when the first cross-module *perk* ships (see Entitlements). `dependsOn` v1 is
  hard-deps only.

### Webhooks / cron (Slice 0d)
- 🔁/✅ **Option B — generic hand-authored dispatcher routes, now; Option A (codegen-emit
  `route.ts`) only if B rots** (proposal said "B v1 → A long-term"; we de-prioritized A).
  Decisive reason: webhook/cron endpoints use **none** of the filesystem-tied Next.js
  features (`layout`, `generateMetadata`, `generateStaticParams`, `loading`/`error`) that
  justify codegen for *page* routes — so a generic dispatcher is the *correct* shape, not a
  compromise.
  - Files (generic, parameterized, one-time): `apps/web/app/api/modules/[moduleSlug]/webhooks/[hookSlug]/route.ts`
    and `apps/web/app/api/cron/[jobSlug]/route.ts`.
  - Module side mirrors `routers.ts`: a new server-only `packages/modules/src/webhooks.ts`
    (`moduleWebhooks = { ticketing: ticketingWebhooks }`). New module = one line + a handler.
- ✅ **Webhook resolves tenant from Stripe metadata / the Connect `account`, NOT the Host
  header** — the one deliberate exception to the host-only rule. Reinforced by Connect
  Standard (Connect webhooks carry the `account` field).

### Mint reliability (Slice 2)
- 🔁 **Sync-persist + inline-deliver + cron fallback** (proposal listed three options; we
  chose the hybrid). Webhook does ONLY: verify sig → dedupe on Stripe **event id** → insert
  order+ticket rows (`status` e.g. `paid,undelivered`) in one transaction → return 200
  fast. Then attempt delivery (QR→PDF→bucket→email) **inline** for happy-path latency; a
  **status column + cron-sweep** (the 0d cron consumer, **built now**) retries anything that
  failed inline. Crash-safe + idempotent + low-latency.

### Anonymous-buyer tier (Slice 0e)
- ✅ `publicTenantMutationProcedure` — tenant from Host only, writes allowed, tenant_id
  pinned server-side, **idempotency key required** (unique + `ON CONFLICT`).
- 🔁 **Abuse/rate-limiting = Vercel edge (BotID + WAF), NOT an app-level token-bucket**
  (proposal recommended building a primitive + Redis). App layer owns only idempotency
  (correctness). ⚠️ **Verify BotID/WAF apply cleanly to an unauthenticated POST route**
  before relying on it.
- ✅ Tickets keyed to **email + a signed token** (stream share-link model: random-UUID PK
  *is* the ~122-bit bearer token), public no-auth resolver at `/t/[token]`. No member
  account required → this is *why* ticketing ships before identity.

### events module (Slice 1)
- 🔁 **Build a CLEAN NEW `events` module; `git rm` `shows`.** (Proposal chose
  evolve-in-place rename + data migration — rejected.) Rationale: ~no real data (only the
  dev seed), `/shows`→`/events` breaks URLs either way (so the "continuity" benefit was
  illusory), and **drizzle-kit auto-diff would drop+recreate `m_shows_shows` and silently
  lose data**. Clean build = copy the shows pattern, **add `capacity`/`status`/`visibility`,
  drop `ticketUrl`**, remove shows from `registry.ts`/`routers.ts`/`schemas.ts`/`package.json`,
  update `seed.ts`, regenerate codegen. **Eliminates risk R8.**

### Member identity (Slice 5 — the big `apps/web` one, deferred to last)
- 🔁 **Member login is served PER-TENANT, ON the tenant host** (`events.farrago.club/login`),
  cookie scoped to `.farrago.club` via `@supabase/ssr`. **The proposal's recommended
  "root-hosted login + cross-subdomain cookies" is physically impossible here** —
  `events.farrago.club` and `modules.fm` are different registrable domains; cookies can't
  cross. (Cross-domain SSO handoff was considered and rejected as overkill for now.)
  - `apps/web` footprint: un-block `/login` on tenant hosts (middleware), **add session
    refresh on tenant hosts**, **auth-aware `s/[host]/layout.tsx`**, new **member procedure
    tier** (tenant-from-Host + verify member session).
- ✅ **Members = shared `auth.users`** (one GoTrue), distinguished by an
  `m_memberships_members(tenant_id, user_id)` row (operator = `tenant_members` row; one
  human can be both). Member signup UX must handle "email already exists → log in". Scoping
  safety: member procedures check the membership row, operator procedures check
  `tenant_members`; **session-existence alone never grants anything**.

### Memberships module (Slice 6)
- ✅ Billing v1: **one monthly price** (no tiers/annual), **no free trial**, **grace
  through `past_due`** then revoke on `unpaid`/`canceled`, **one free QR per event** for
  active members (reuses the ticketing mint pipeline).
- 🔁/➕ **Make the membership system flexible/extensible across tenants** (user directive):
  multiple tiers + varied perks per tenant (e.g. cheap tier → `stream` downloads, paid tier
  → `events` access). Decision: **model tiers + perks as DATA** (`m_memberships_tiers` with
  Stripe price id; perks as structured **entitlements**) and expose a **typed membership
  service** (`hasEntitlement(tenantId, userId, key)` / `getMemberStatus()`), **but
  hard-gate v1** — only build the free-QR perk now; cross-module gating (stream/events) +
  the soft-dependency flavor land when the first real cross-module perk ships.

### RLS / security
- 🔁 **RLS deferred ENTIRELY** (proposal default was "add RLS to new money tables").
  Reason: enabling RLS while queries run as the service role is **security theater** (service
  role bypasses RLS); real RLS forces a whole **connection re-architecture** (per-request
  role-scoped connections + tenant session-context via `set_config`/`current_setting`) that
  benefits *all* tables, not just money ones. → Isolation stays **app-layer only** (manual
  `WHERE tenant_id`), like every existing table.
  - ⚠️ **HARD GATE: revisit before real money flows in production.** A forgotten
    `WHERE tenant_id` on a money/PII table is a silent cross-tenant leak. Cheapest
    mitigation if the full re-arch is too big: a **mandatory tenant-scoped query
    wrapper/helper** so a query *can't* be written without `tenant_id`. This is a
    pre-launch checklist item, not optional.

### Smaller confirmations (proposal defaults accepted)
- ✅ One workstream dir (`farrago-modules/`); split only if scope balloons.
- ✅ `tenants.type` (artist/community/promoter) **not** added — purely cosmetic for now,
  no schema change unless behavior must branch.
- ✅ Door scanner = **module-owned signed scanner session** (per-event/tenant link or PIN,
  short-lived signed cookie, scan-only, revocable). No operator accounts for casual door
  staff; operator login as organiser fallback. No member-identity dependency.

---

## 1b. Build & verification standards (apply to EVERY slice — standing rules)

- **Test active changes, don't guess.** Use the **`/webapp-testing`** skill (installed
  globally — Playwright toolkit) to drive the running app and *observe real behavior* —
  verify frontend flows, debug UI, capture screenshots, read browser logs. A change isn't
  "done" because the code looks right; exercise it. (Run under the real runtime — Next App
  Router via `pnpm dev`, never a Vite harness — per [[feedback_match_runtimes]].)
- **Mobile-first is crucial.** We support all platforms, but **most users arrive on
  mobile**, so design and build mobile-first, then enhance up:
  - **Test across breakpoints** (mobile → tablet → desktop) with `/webapp-testing`; confirm
    every new surface is genuinely responsive, not just desktop-shrunk.
  - **Use the mobile-first primitives.** For any modal/dialog use the custom
    **`DialogDrawer`** (`packages/ui/src/components/dialog-drawer.tsx`) — it renders a
    `<Dialog>` on desktop and a `<Drawer>` on mobile automatically (pass `drawerDesktop` to
    force the drawer everywhere). Don't hand-roll raw `<Dialog>` for things a touch user hits.
    Prefer the existing responsive components in `packages/ui` over bespoke layouts.
  - Touch targets, scroll/keyboard behavior, and the mobile preview (`pnpm dev:mobile`,
    Tailscale) all matter for ticketing/checkout/scanner UX, which is overwhelmingly phone-used
    (door scanning is literally a phone). See [[reference_dev_mobile_clobbers_tunnels]].

---

## 2. Revised slice plan (build order — strict foundations-first, big-bang ship)

| # | Slice | Net change vs proposal |
|---|---|---|
| 0a | Inter-module deps: `dependsOn` + sync validation + **typed service API** + **cascade-with-confirm enable** / **refuse-on-disable** | **Heavier** (service API + cascade UX + dashboard edit) |
| 0b | `packages/payments`: Stripe + `DEV_STUB_STRIPE`, **Connect Standard** (OAuth), Billing helpers, `tenant_stripe_accounts(account_type,…)`, **no secrets table** | **Lighter** (no secrets; Standard = OAuth) |
| 0c | `packages/email`: React Email + `sendEmail` (Resend prod / Mailpit dev); module-template convention; unblocks `members.invite` | unchanged |
| 0d | **Option-B generic** webhook + cron dispatcher routes (+ `webhooks.ts` wiring); cron consumer **built now** | **Lighter** (no codegen target) |
| 0e | `publicTenantMutationProcedure` (idempotency) + private `tenant-tickets` bucket; **rate-limit via Vercel edge** | **Lighter** (no token-bucket/Redis) |
| 1 | **Clean new `events` module** (+capacity/status/visibility, −ticketUrl); `git rm` shows; Farrago tenant + `events.farrago.club` | **Lighter** (no rename migration; R8 gone) |
| 2 | ticketing: checkout → webhook → **sync-persist + inline-deliver + cron-fallback** mint (QR/PDF→bucket→email); `/t/[token]` | unchanged |
| 3 | ticketing: `/scan` (**module-owned signed scanner session**) + guestlist union + inventory/holds + expiry cron | unchanged |
| 4 | ticketing: refunds, sold-out/capacity, orders/tiers Manager, receipts | unchanged |
| 5 | **member identity** (the big `apps/web` slice): **per-tenant login on tenant host**, session refresh on tenant hosts, auth-aware `s/[host]` layout, member procedure tier, shared `auth.users`+membership row | refined (cookie strategy corrected) |
| 6 | memberships: subscriptions (Stripe Billing) + lifecycle webhooks→status; **tiers/perks as data + membership service**, **hard-gate v1** (free QR); member portal | refined (extensible model) |
| **7** | ➕ **Platform→tenant billing**: per-tenant platform subscriptions + multi-tenant "label" premium tier | **NEW, deferred** |

`apps/web`-touch ledger (now **three** generic touch-points): (1) webhook+cron dispatchers
(0d), (2) dependency-aware enable flow in `/dashboard/modules` (0a), (3) member-auth surface
on tenant hosts (5). All generic platform capabilities, none per-module.

---

## 3. Residual risks / things to verify before/while building

- ⚠️ **RLS pre-launch gate** (see above) — app-only isolation until then.
- ⚠️ **Verify Vercel BotID/WAF** cover an unauthenticated POST checkout route as needed.
- ⚠️ **Confirm current (2026) Stripe Connect Standard specifics** before 0b: application-fee
  + refund mechanics on direct charges, and whether embedded components are good enough on
  Standard to keep the future "label" feature viable without an early Express migration.
- ⚠️ **Buckets via hand-authored SQL** (`tenant-tickets`, mirror `0006_tenant_audio_bucket.sql`)
  = prod schema change → **flag for human, don't auto-apply.**
- ⚠️ **Doc drift to fix as we go:** `README.md:48` ("email exists"),
  `architecture.mdx:396-401` (webhook/cron handlers exist), `architecture.mdx:617-635`
  (RLS exists) — all claim things absent on disk.

---

## 4. Still open (not yet decided — lower stakes)

- `/t/[token]` exact token TTL / single-use semantics (accepted stream-pattern by default;
  refine in Slice 2).
- events schema final field list; guestlist + inventory-holds data model (Slice 3 detail).
- Stripe/email **dev-stub** exact shape (`DEV_STUB_STRIPE` mirroring `DEV_STUB_VERCEL`;
  email → Mailpit `:54324`).
- Slice 7 platform-billing design (deferred wholesale).
