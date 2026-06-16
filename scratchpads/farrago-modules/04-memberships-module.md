# 04 — Memberships module (Farrago's "near future" goal)

> **Status:** design / proposal. Touches **`apps/web`** (member auth) — see "human sign-off" flags throughout.
> **Depends on:** [[03-ticketing-module]] (reuses the mint pipeline for free member QRs) and [[02-events-module]] (member-gated visibility, upcoming events feed).
> **Cross-cutting platform work owned by:** [[05-platform-upgrades]] · phased plan + risks in [[06-roadmap-risks]] · unresolved decisions feed [[07-open-questions]].

## The hard truth (read this first)

Ticketing ([[03-ticketing-module]]) is buildable on the platform **as it stands** — anonymous buyers ride the existing `publicTenantProcedure` (tenant resolved from Host, `procedures.ts:227-259`), and tickets are keyed to an email + a signed token, never a logged-in user. **Memberships is different.** It requires a thing modules.fm does not have *at all*: an **end-user / member identity** — a person who logs in *on the tenant's own site* (`events.farrago.club`) and is **not** a tenant operator.

Every authenticated identity in modules.fm today is a tenant **operator** (`tenant_members` owner/editor/viewer, `procedures.ts:108-149`) or a **platform admin** (`profiles.isPlatformAdmin`, `procedures.ts:158-173`). There is no fan/member/customer concept (`auth-tenant-ownership-packages-auth-apps.md#4`). Worse, four structural facts actively block member login on a tenant host:

1. **Auth cookies live on the root host only** — `modules.fm` / `localhost` (`architecture.mdx:972`); middleware refreshes Supabase sessions *only on root hosts* (`middleware.ts:132-135`).
2. **Middleware blocks `/login`, `/signup`, `/auth` on tenant hosts** by same-host-redirecting to `/` (`middleware.ts:61-68,116-122`) — a fan literally cannot reach a login surface on `events.farrago.club`.
3. **The tenant microsite layout deliberately does not mount `AuthProvider` and never reads auth state** (`s/[host]/layout.tsx:36-38`).
4. **No oRPC rung resolves tenant-from-Host *and* verifies a logged-in user.** The ladder is `publicProcedure → authedProcedure → tenantProcedure(operator, x-tenant-id) → moduleProcedure` plus `publicTenantProcedure`(Host, anonymous) — there is no "authed end-user scoped to a public tenant host" (`auth-tenant-ownership-packages-auth-apps.md#5`).

So memberships cannot be a pure-codegen module like events/ticketing. It is gated on a **new end-user / member identity layer** that genuinely edits `apps/web`. That layer is the largest single platform change in this whole effort. **It is specified in detail in [[05-platform-upgrades]] (gap #6); this doc summarizes it and designs the module that sits on top.**

> **Sequencing consequence:** do **not** start memberships until ticketing's mint pipeline + `packages/payments` + `packages/email` exist, *and* the member-identity layer is signed off. See [[06-roadmap-risks]].

## Recommendation (TL;DR)

- **Build the member identity layer as a thin platform addition, then the module on top.** Members are **Supabase Auth users** (same GoTrue, same `auth.users`) distinguished from operators by *the absence of a `tenant_members` row and the presence of a `m_memberships_members` row* — **not** a separate auth project. One GoTrue keeps dev simple; the distinguishing signal is a membership row, queried by the new procedure tier. **(human sign-off — [[05-platform-upgrades]] #6)**
- **Serve member login on the root host with a cross-subdomain cookie**, redirecting back to the tenant. This is the smaller `apps/web` change vs. unblocking `/login` on every tenant host. **(human sign-off)** See [Member auth: where login lives](#21-member-auth-where-login-lives).
- **Use Stripe Billing (subscription-mode Checkout + Customer Portal) via `packages/payments`** — the same package ticketing uses, extended with recurring/billing helpers. **(human sign-off — `packages/payments` itself: [[05-platform-upgrades]] #2)**
- **Membership status is the single source of truth, driven by webhooks.** `active member ≡ status ∈ {active, trialing} AND current_period_end > now()`. Never gate on a cached flag.
- **Free member QR reuses ticketing's mint pipeline verbatim** — that is *why* this module depends on ticketing. A member "claims" a comp ticket row (one-per-member-per-event unique constraint) that flows through the exact same QR/PDF/email/scanner path.

---

## 1. Subscriptions & member data model (`m_memberships_*`)

Standard module conventions ([[01-current-architecture]]): tables are `m_memberships_*`, first column after `id` is `tenant_id uuid NOT NULL → tenants.id ON DELETE CASCADE`, re-exported via `schemas.ts → db/schema/index.ts` so drizzle-kit sees them (`platform-gaps…#6`, tenant-isolation rule). Wiring is one line in `registry.ts` + one in `routers.ts` + N `pgTable`s in `schemas.ts` + subpath entries in `packages/modules/package.json`, then `pnpm modules:sync` (see [[01-current-architecture]]).

```
┌──────────────────────────┐
│  auth.users (Supabase)   │  one GoTrue, shared with operators
└────────────┬─────────────┘
             │ user_id (nullable until first login; email is the stable key)
┌────────────▼─────────────────────────────────────────────┐
│ m_memberships_members                                     │
│  id, tenant_id→tenants(cascade), user_id?, email,         │  ← the "fan" row.
│  display_name?, created_at                                │    NOT tenant_members.
│  UNIQUE (tenant_id, email)                                │
│  UNIQUE (tenant_id, user_id) WHERE user_id IS NOT NULL    │
└────────────┬──────────────────────────────────────────────┘
             │ 1 ── 0..1 (current subscription)
┌────────────▼─────────────────────────────────────────────┐
│ m_memberships_subscriptions                               │
│  id, tenant_id→tenants(cascade), member_id→members,       │
│  stripe_customer_id, stripe_subscription_id (unique),     │
│  status, current_period_end, price_id, tier,              │  ← webhooks write here.
│  cancel_at_period_end, updated_at                         │    status = source of truth.
└───────────────────────────────────────────────────────────┘
```

### Illustrative Drizzle sketch (not final schema)

```ts
// packages/modules/src/memberships/schema.ts  (re-exported via schemas.ts)
import { pgTable, uuid, text, integer, timestamp, boolean, unique, index } from 'drizzle-orm/pg-core';
import { tenants } from '@modules-fm/db/schema';

export const memberships_members = pgTable('m_memberships_members', {
  id:          uuid('id').primaryKey().defaultRandom(),
  tenantId:    uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  userId:      uuid('user_id'),                       // → auth.users.id; null until first login (email-keyed before that)
  email:       text('email').notNull(),               // stable key; lowercased at write
  displayName: text('display_name'),
  createdAt:   timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uqEmail:  unique('uq_members_tenant_email').on(t.tenantId, t.email),
  // partial unique on (tenant_id, user_id) WHERE user_id IS NOT NULL — hand-authored SQL (drizzle can't express partial unique cleanly)
  byUser:   index('ix_members_tenant_user').on(t.tenantId, t.userId),
}));

export const memberships_subscriptions = pgTable('m_memberships_subscriptions', {
  id:                   uuid('id').primaryKey().defaultRandom(),
  tenantId:             uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  memberId:             uuid('member_id').notNull().references(() => memberships_members.id, { onDelete: 'cascade' }),
  stripeCustomerId:     text('stripe_customer_id').notNull(),
  stripeSubscriptionId: text('stripe_subscription_id').notNull(),
  status:               text('status').notNull(),     // mirrors Stripe: active|trialing|past_due|canceled|incomplete|unpaid|incomplete_expired|paused
  currentPeriodEnd:     timestamp('current_period_end', { withTimezone: true }).notNull(),
  priceId:              text('price_id').notNull(),    // Stripe Price id (the plan)
  tier:                 text('tier'),                  // optional human label: "supporter" | "patron"
  cancelAtPeriodEnd:    boolean('cancel_at_period_end').notNull().default(false),
  updatedAt:            timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uqStripeSub: unique('uq_sub_stripe_id').on(t.stripeSubscriptionId),
  byMember:    index('ix_sub_tenant_member').on(t.tenantId, t.memberId),
  byStatus:    index('ix_sub_tenant_status').on(t.tenantId, t.status),
}));
```

Notes:
- **`email` is the durable key, `user_id` is filled in lazily** on first login (mirrors ticketing keying tickets to email). A buyer who later signs up gets the same `member` row reconciled by email.
- **`tier`/`price_id`** let one tenant offer multiple plans; "active member" is plan-agnostic (status + period) unless a feature checks `tier`.
- **One active subscription per member** is enforced in app logic (Stripe allows several); keep the row, gate on status. A `WHERE current = true` partial index is an option if multi-row history is wanted.
- **RLS:** these are PII + money-adjacent tables. The platform has **no RLS on app tables today** (`db/client.ts:12-19`, single privileged pool; manual `WHERE tenant_id`). Recommend real RLS here as defence-in-depth — flagged in [[05-platform-upgrades]] #8. **(human sign-off)**

---

## 2. The member identity layer (summarized — owned by [[05-platform-upgrades]] #6)

This is the gate. Three pieces:

### 2.1 Member auth: where login lives

The constraint: cookies are root-host-only (`architecture.mdx:972`), and tenant hosts block `/login` (`middleware.ts:116-122`). Two viable shapes — **recommend (A)**:

| | (A) Root-hosted login + cross-subdomain cookie **(recommended)** | (B) Per-tenant member auth surface |
|---|---|---|
| Flow | Member clicks "Log in" on `events.farrago.club` → bounced to `modules.fm/m/login?return=events.farrago.club` → after auth, cookie set with `Domain=.farrago.club` (or platform root) → redirect back | Unblock `/login`/`/auth` on tenant hosts; serve a member-only auth surface there |
| `apps/web` edits | Add a `/m/*` member-auth route group on root; widen cookie `Domain`; teach middleware to refresh member sessions on tenant hosts | Rework the `PLATFORM_ONLY_PATH_PREFIXES` block (`middleware.ts:61-68`) per host; add auth surface to `s/[host]` |
| Cross-domain caveat | `events.farrago.club` is a **custom domain**, not `*.modules.fm` — a `.modules.fm` cookie won't reach it. Needs a cookie on the custom apex, or an OAuth-style token handoff redirect | Self-contained per host (no cross-domain cookie problem) |
| Verdict | Smaller blast radius on the *operator* auth model; but the custom-domain cookie problem is real | Larger middleware surgery; touches the public-microsite contract more |

> **Custom-domain reality check (adversarial):** option (A)'s "cross-subdomain cookie" cleanly covers `*.modules.fm` tenants but **not** `events.farrago.club`. For custom domains you need either (a) a redirect-based session handoff (root mints a short-lived code, custom domain exchanges it for a first-party cookie on `farrago.club`), or (b) per-custom-domain auth (drifts toward option B). **This is the single thorniest unresolved detail — flagged for [[07-open-questions]] and [[05-platform-upgrades]] #6.**

Either way: **middleware must refresh Supabase sessions on tenant hosts** for members (today it deliberately does not — `middleware.ts:132-135`), and **the `s/[host]` layout must become auth-aware** for member surfaces (today deliberately auth-less — `s/[host]/layout.tsx:36-38`). Both are real `apps/web` edits. They are justified because the membership UX *is* on the tenant site. **(human sign-off)**

### 2.2 Distinguishing members from operators

Same `auth.users`. A user is a **member of tenant T** iff a `m_memberships_members(tenant_id=T, user_id=…)` row exists. A user is an **operator of T** iff a `tenant_members(tenant_id=T, user_id=…)` row exists. These are orthogonal — the same human *could* be both (a Farrago staffer who also subscribes). Never reuse `tenant_members` for fans (`auth-tenant-ownership-packages-auth-apps.md` "Reuse for Farrago").

### 2.3 The new member procedure tier

A new rung modeled on `publicTenantProcedure` (resolve tenant from **Host**, never client input — `procedures.ts:227-259,981`) **plus** a verified member session:

```
memberProcedure  =  resolve tenant from Host (parseHost + resolveTenant)
                  +  supabase.auth.getUser()      // authoritative JWT check
                  +  load m_memberships_members WHERE (tenant_id, user_id)
                  →  context.{ tenant, member, db }   // throws if not a member of THIS tenant
```

This is the surface for `myTickets`, `claimEventQr`, `manageSubscription`, etc. It is **greenfield** (`auth-tenant-ownership-packages-auth-apps.md` gap "oRPC has no rung for authed end-user scoped to a public tenant host"). Full spec in [[05-platform-upgrades]] #6. Anonymous reads (plan listing, public event list) keep using `publicTenantProcedure`; operator management of plans/members uses `moduleProcedure('memberships')`.

---

## 3. Stripe Billing (recurring) via `packages/payments`

Reuses the same `packages/payments` package ticketing introduces (singleton client + `DEV_STUB_STRIPE` dev stub, mirroring `packages/domains` — [[05-platform-upgrades]] #2), extended with **billing helpers**: `createSubscriptionCheckout`, `createBillingPortalSession`, plus the shared `constructWebhookEvent`.

### Subscribe flow (member or soon-to-be member)

```
[member on events.farrago.club] "Become a member"
   → memberProcedure.createSubscriptionCheckout({ priceId })
       • ensure m_memberships_members row (by email/user)
       • ensure Stripe Customer (stash stripe_customer_id on first subscribe)
       • payments.createSubscriptionCheckout({ mode:'subscription', customer, line_items:[{price}],
           metadata:{ tenantId, memberId } })          ← tenantId in metadata: webhook resolves tenant from THIS, not Host
   → redirect to Stripe-hosted Checkout
   → success_url back to events.farrago.club/membership
   ↓ (async, source of truth)
[Stripe webhook] → generic dispatcher (apps/web/api/modules/[slug]/webhooks/[hook]) → memberships handler
       • verify sig (payments.constructWebhookEvent)
       • resolve tenant from event metadata / customer (NOT Host — webhooks have no tenant Host)
       • upsert m_memberships_subscriptions(status, current_period_end, price_id, tier)
```

The webhook **must not** resolve tenant from Host (Stripe calls a platform URL with no tenant context) — it resolves from `metadata.tenantId` / the Customer. This is exactly the generic webhook dispatcher in [[05-platform-upgrades]] #4 (oRPC's RPC handler cannot take raw-body signed webhooks — `handler.ts:54-66`).

### Manage flow

`memberProcedure.openBillingPortal()` → `payments.createBillingPortalSession({ customer, return_url })` → Stripe **Customer Portal** (member updates card, cancels, switches plan). All resulting changes flow back as webhooks → status. **We never mutate subscription state from the UI; the portal + webhooks own it.**

### Subscription-lifecycle webhooks → status mapping

| Stripe event | Action on `m_memberships_subscriptions` |
|---|---|
| `checkout.session.completed` (mode=subscription) | Create row from the new subscription (status, period, price) |
| `customer.subscription.created` / `.updated` | Upsert status, `current_period_end`, `price_id`, `cancel_at_period_end`, `tier` |
| `customer.subscription.deleted` | Set `status='canceled'` (access ends at `current_period_end`, or immediately per policy) |
| `invoice.paid` | Renewal — advance `current_period_end`, ensure `status='active'` |
| `invoice.payment_failed` | `status='past_due'` (or `unpaid`) — grace handling per policy → [[07-open-questions]] |

**Source-of-truth rule (cite in code):**

```ts
const isActiveMember =
  (sub.status === 'active' || sub.status === 'trialing') &&
  sub.currentPeriodEnd > new Date();
```

Mirrors Farrago-native's webhook→status mapping (see [§6](#6-mapping-to-the-farrago-native-design)). **Idempotency:** dedupe on Stripe `event.id`; subscription upserts key on `stripe_subscription_id` (unique). **Cron reconciliation** (optional, [[05-platform-upgrades]] #4) can sweep `past_due`/near-expiry rows against Stripe to self-heal missed webhooks.

---

## 4. The member portal (tenant site)

Mounted under `s/[host]/(modules)/membership/*` — same place `shows` mounts, via route codegen ([[01-current-architecture]]). Unlike today's public microsite, these pages are **auth-aware** (see §2). RSC pages read via `createRouterServerCaller(appRouter, headers)` (`client/server.ts:49-72`); cache tags `tenant:{id}:memberships[:member:{id}]` + `revalidateTag` (shows precedent, `orpc.ts:74-78`).

| Surface | Data | Procedure |
|---|---|---|
| **Membership home** | status (active/trialing/past_due), renewal date, plan/tier | `memberProcedure.me()` |
| **Upcoming events** | events list filtered to member-visible (public + members_only + exclusive) | reads **events** via the sanctioned cross-module path ([§5](#5-members-only--exclusive-event-gating)) |
| **Free QR per event** | "Claim my ticket" → comp ticket | `memberProcedure.claimEventQr({ eventId })` |
| **My Tickets** | upcoming + past tickets (comped + purchased), QR/PDF signed URLs | `memberProcedure.myTickets()` |
| **Manage subscription** | Stripe Customer Portal | `memberProcedure.openBillingPortal()` |

### Free QR per event — the reason membership depends on ticketing

A member's free ticket is **a ticket** — it must scan at the door identically to a paid one. So `claimEventQr` **reuses ticketing's mint pipeline verbatim** ([[03-ticketing-module]]): it inserts a `m_ticketing_tickets` row (type = comp/member, `event_id`, generated `qr_token`, status `valid`) and runs the same QR → PDF → email → `tenant-tickets` bucket flow. This is **the** justification for `memberships dependsOn ['ticketing','events']`.

```
member.claimEventQr({ eventId })
  guard: isActiveMember (status source-of-truth) AND event visible to member
  guard: UNIQUE (tenant_id, event_id, member_id) on the comp ticket  ← one free QR per member per event
  → ticketing.mintComp({ eventId, memberId, email })   // SANCTIONED cross-module call (see §5)
  → same QR/PDF/email/scanner path as a paid ticket
```

The **one-per-member-per-event** constraint lives on the comp ticket (a partial unique on the ticketing table for comp rows, or a dedicated `m_ticketing_member_claims` join). Door scanner ([[03-ticketing-module]]) validates by `qr_token` and is **identity-agnostic** — it never needs to know the holder is a member. **(Schema detail to confirm with ticketing owner — [[07-open-questions]].)**

> **Cross-module dependency — flagged.** `memberships → ticketing → events` needs the `dependsOn` manifest field + enable-time cascade/validation ([[05-platform-upgrades]] #1). The v1 read path is a **direct cross-package Drizzle import within `packages/modules`** (all modules ship in one package, so it compiles today — `platform-gaps…#1`); `mintComp` is a small typed helper ticketing exports for memberships to call in-process. Govern it via the declared dependency. **(human sign-off — `dependsOn` is a new platform concept.)**

---

## 5. Members-only / exclusive event gating

Events gains `visibility ∈ {public, members_only, exclusive}` ([[02-events-module]] — replaces the removed external `ticketUrl`). Gating is **server-side only** — never a client check:

- **public** — anyone (`publicTenantProcedure`).
- **members_only** — `memberProcedure` + `isActiveMember`. Anonymous/expired callers get `notFound()`/`forbidden()`.
- **exclusive** — `members_only` + an additional check (specific `tier`, or an explicit allowlist row). Decide per Farrago need.

The events public listing (`publicTenantProcedure`, two-tier reads from [[02-events-module]]) returns only `public` events to anonymous visitors. The member portal's "upcoming events" uses the member-tier read and includes `members_only`/`exclusive` the caller is entitled to. Free-QR claim re-checks visibility *and* `isActiveMember` server-side at claim time (defence-in-depth — never trust the list filter alone). This crosses into events tables, so it rides the same sanctioned `dependsOn` read path as §4.

---

## 6. Mapping to the Farrago-native design

Farrago today runs a single-tenant membership on Stripe Billing + Supabase Auth. **What ports cleanly, what changes:**

| Concept | Farrago-native (single-tenant) | modules.fm memberships |
|---|---|---|
| Member identity | Supabase `auth.users` directly = the member | Supabase `auth.users` **+ `m_memberships_members(tenant_id,…)`** — tenant-scoped, distinct from operators |
| Subscription data | `stripe_customer_id`, `stripe_subscription_id`, `status`, `current_period_end`, `price_id` | **Same shape**, `m_memberships_subscriptions` + `tenant_id` |
| Recurring billing | Stripe Billing: subscription Checkout + Customer Portal | **Same**, via `packages/payments` |
| Webhook → status | `customer.subscription.*` + `invoice.*` → status; `active`/`trialing` + period gate | **Same mapping** (§3), via the generic webhook dispatcher |
| "Active member" | `status active/trialing AND period_end > now` | **Identical rule** |
| Login | one app, one auth domain | **The hard part** — multi-tenant member auth on a tenant/custom-domain host (§2) |

**The data model + Stripe integration + webhook→status logic transfer almost 1:1** — reuse Farrago's proven mapping. **The only genuinely new thing is the multi-tenant member identity layer** (tenant-scoped member rows, member-on-tenant-host login, the member procedure tier). That is the cost of going multi-tenant, and it is the whole reason this doc leads with it.

---

## Open questions (feed [[07-open-questions]])

1. **Where do member auth cookies live?** Root-hosted login + cross-subdomain cookie covers `*.modules.fm` but **not** custom domains like `events.farrago.club` — needs a redirect-based session handoff or per-custom-domain auth. **Thorniest unresolved item.** (§2.1)
2. **Shared vs separate auth instance?** Recommend shared GoTrue (members distinguished by a membership row, not a separate project). Risk: operator-vs-fan identity collision for a person who is both. Confirm acceptable. (§2.2)
3. **Trial & grace policy.** Offer `trialing`? On `invoice.payment_failed` → `past_due`, how long does access persist before lockout? On `subscription.deleted`, does access end immediately or at `current_period_end`? Drives the `isActiveMember` edges. (§3)
4. **Comp-ticket uniqueness ownership.** Does the one-free-QR-per-member-per-event constraint live on ticketing's tickets table (partial unique on comp rows) or a memberships-owned `member_claims` join? Needs alignment with [[03-ticketing-module]]. (§4)
5. **`dependsOn` semantics.** Cascade-enable ticketing+events when memberships is enabled, or refuse with a clear error? ([[05-platform-upgrades]] #1)
6. **RLS on money/PII tables.** Add real RLS for `m_memberships_*` (and ticketing's tables) or explicitly accept app-only `WHERE tenant_id` scoping? ([[05-platform-upgrades]] #8)
7. **Multiple plans / tiers.** Does Farrago launch with one plan or several (`tier`)? Affects `exclusive` gating and the portal's plan-switch UX. (§1, §5)
