# 03 — Ticketing module (NEW)

> **Farrago's "now" goal: replace Webflow e-commerce.** A new `ticketing` module that hangs paid ticket tiers off events ([[02-events-module]]), lets an anonymous visitor buy a ticket on `events.farrago.club` with no account, mints QR + PDF tickets on payment, delivers them by email + a login-free token page, and provides a door scanner + guestlist for the promoter.
>
> Research/proposal only. No code, no schema applied, no deploy. Drizzle sketches are **illustrative**. Citations are `file:line` (modules.fm code = source of truth) and `doc#section` (canonical MDX). Cross-module + platform plumbing this module depends on lives in [[05-platform-upgrades]]; phasing/risk in [[06-roadmap-risks]]; consolidated questions in [[07-open-questions]].

---

## Recommendation (read first)

Build `ticketing` as a **second full module that copies the `shows`/`stream` patterns verbatim** and **depends on `events`**. The structurally hard parts already have a reference implementation in this repo — they just need new tables and three pieces of greenfield plumbing owned in [[05-platform-upgrades]]:

1. **Reuse `stream`'s private-bucket + share-link-token model wholesale.** A ticket's UUID PK **is** the QR token and **is** the auth, exactly like `m_stream_share_links` (`packages/modules/src/stream/schema.ts:183-221`, resolver `routes/SharePage.tsx:42-48`). QR/PDF go in a new **private `tenant-tickets` bucket** (copy `packages/db/drizzle/0006_tenant_audio_bucket.sql`) and are served by signed URLs (`signAudioReadUrl` clone — `packages/db/src/storage/server.ts:90-105`). No login anywhere on the buyer side.
2. **The only blocking new platform capabilities** (all in [[05-platform-upgrades]], all needing human sign-off): `packages/payments` (Stripe), `packages/email` (Resend/Mailpit), the generic **webhook dispatcher route** in `apps/web`, a `publicTenantMutationProcedure` rung, and a `dependsOn` manifest field. None are ticketing-specific — they are the platform's payments/email/anonymous-write/inter-module spine.
3. **Scanner auth: recommend a module-owned signed cookie/PIN** (mirror Farrago's existing `scannerAction`), NOT real Supabase accounts for door staff. Offer operator-`moduleProcedure` as the zero-new-primitive fallback. See §5.
4. **Run mint → QR → PDF → email inline in the webhook handler** at launch (sub-second with `pdf-lib`), with a ticket `status` column + cron retry sweep as the reliability backstop (`packages/modules/scripts/vercel-json-codegen.ts:33-53` already emits cron paths; the consumer route is built once in [[05-platform-upgrades]]).

Net: ticketing itself is **pure codegen + new tables + new module package files** — zero `apps/web` hand-edits. The `apps/web` touches (webhook + cron dispatchers) are generic, one-time, and shared by every future paid module.

---

## 1. Data model — `m_ticketing_*`

All tables follow the platform convention (`architecture.mdx#5-database-schema:606-615`, exemplified by `packages/modules/src/shows/schema.ts:42-67`): name `m_ticketing_*`; `id uuid PK default gen_random_uuid()` first; **`tenant_id uuid NOT NULL → tenants.id ON DELETE CASCADE`** immediately after; every export re-listed in `packages/modules/src/schemas.ts` (one line each) so drizzle-kit's multi-path config sees them (`packages/db/drizzle.config.ts:31-40`).

### 1.0 The cross-module FK decision (read before the sketch)

`ticket_types.event_id` points at `m_events_events.id` — a **cross-module reference**, which the docs forbid (`architecture.mdx:615` "Modules never reference another module's tables directly"). Two options (decided in [[05-platform-upgrades]], flagged in §7):

- **(A) Real Postgres FK** — drizzle-kit emits it, `migrate-prod` applies it; but it creates a hard build/deploy ordering coupling and violates the stated rule.
- **(B) Loose UUID reference, integrity at the CRUD layer** — exactly the established `cover_asset_id` pattern (`packages/modules/src/shows/schema.ts:58`, header `:24-27`; `database-layer#loose-asset-references`).

**Recommendation: (B) for the `event_id` column** (cross-module, governed by the `dependsOn` declaration), **(A) for intra-module FKs** (`tickets.order_id → orders.id`, `tickets.ticket_type_id → ticket_types.id`) — intra-module FKs are blessed precedent (`m_stream_tracks.album_id → m_stream_albums.id` cascade, `stream/schema.ts:114-116`).

### 1.1 Illustrative Drizzle sketch (NOT to apply)

```ts
// packages/modules/src/ticketing/schema.ts  — ILLUSTRATIVE ONLY
import { pgTable, uuid, text, integer, timestamp, boolean, index, uniqueIndex, pgEnum } from 'drizzle-orm/pg-core';
import { tenants } from '../../../db/src/schema/core'; // FK target (cascade)

export const orderStatus  = pgEnum('m_ticketing_order_status',  ['pending','paid','failed','refunded','cancelled']);
export const ticketStatus = pgEnum('m_ticketing_ticket_status', ['valid','used','void','refunded']);
export const currencyEnum = pgEnum('m_ticketing_currency', ['gbp','eur','usd']);

// ── Ticket types / tiers (one event has N tiers) ────────────────────────────
export const ticketTypes = pgTable('m_ticketing_ticket_types', {
  id:          uuid('id').primaryKey().defaultRandom(),
  tenantId:    uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  // CROSS-MODULE: loose ref to m_events_events.id (no FK — governed by dependsOn:['events']). See §1.0(B).
  eventId:     uuid('event_id').notNull(),
  name:        text('name').notNull(),                  // "Early Bird", "GA", "VIP"
  priceCents:  integer('price_cents').notNull(),        // integer cents, never float
  currency:    currencyEnum('currency').notNull().default('gbp'),
  capacity:    integer('capacity'),                     // null = inherit event capacity / unlimited
  membersOnly: boolean('members_only').notNull().default(false), // memberships gating (see [[04-memberships-module]])
  position:    integer('position').notNull().default(0),         // dnd order, mirrors shows.position
  active:      boolean('active').notNull().default(true),
  createdAt:   timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:   timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byEvent: index('m_ticketing_types_tenant_event_idx').on(t.tenantId, t.eventId, t.position),
}));

// ── Orders (one Stripe Checkout Session = one order; buyer is an EMAIL, no account) ──
export const orders = pgTable('m_ticketing_orders', {
  id:             uuid('id').primaryKey().defaultRandom(),
  tenantId:       uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  eventId:        uuid('event_id').notNull(),           // denormalised for guestlist/queries
  buyerEmail:     text('buyer_email').notNull(),
  buyerName:      text('buyer_name'),
  status:         orderStatus('status').notNull().default('pending'),
  amountCents:    integer('amount_cents').notNull().default(0),
  currency:       currencyEnum('currency').notNull().default('gbp'),
  // Stripe linkage
  stripeSessionId:       text('stripe_session_id'),     // checkout.session id
  stripePaymentIntentId: text('stripe_payment_intent_id'),
  // IDEMPOTENCY: client-supplied key for create-session de-dupe (anonymous writes) + Stripe event de-dupe
  idempotencyKey: text('idempotency_key').notNull(),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:      timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  // UNIQUE idempotency key per tenant → ON CONFLICT makes create-session safe to retry
  uniqIdem:    uniqueIndex('m_ticketing_orders_tenant_idem_idx').on(t.tenantId, t.idempotencyKey),
  uniqSession: uniqueIndex('m_ticketing_orders_session_idx').on(t.stripeSessionId), // webhook de-dupe target
  byEvent:     index('m_ticketing_orders_tenant_event_idx').on(t.tenantId, t.eventId, t.status),
}));

// ── Tickets (one row per scannable QR; the UUID PK IS the token IS the auth) ─────────
export const tickets = pgTable('m_ticketing_tickets', {
  id:           uuid('id').primaryKey().defaultRandom(),  // ← QR token (~122 bits, not enumerable)
  tenantId:     uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  orderId:      uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }), // intra-module FK
  ticketTypeId: uuid('ticket_type_id').notNull().references(() => ticketTypes.id),                // intra-module FK
  eventId:      uuid('event_id').notNull(),               // loose cross-module ref (denormalised)
  qrToken:      uuid('qr_token').notNull().defaultRandom().unique(), // OPTION: separate from id (see §3 note)
  status:       ticketStatus('status').notNull().default('valid'),
  scannedAt:    timestamp('scanned_at', { withTimezone: true }),
  scannedBy:    text('scanned_by'),                       // operator id / scanner-cookie label (audit)
  pdfAssetId:   uuid('pdf_asset_id'),                     // loose ref into core `assets` (rendered PDF)
  holderName:   text('holder_name'),
  holderEmail:  text('holder_email'),                     // copied from order; per-ticket override possible
  createdAt:    timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byOrder:  index('m_ticketing_tickets_order_idx').on(t.orderId),
  byEvent:  index('m_ticketing_tickets_tenant_event_idx').on(t.tenantId, t.eventId, t.status),
  byToken:  uniqueIndex('m_ticketing_tickets_qr_token_idx').on(t.qrToken),
}));

// ── Holds / reservations (OPTIONAL — short-lived inventory locks; expired by cron) ──
export const holds = pgTable('m_ticketing_holds', {
  id:           uuid('id').primaryKey().defaultRandom(),
  tenantId:     uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  ticketTypeId: uuid('ticket_type_id').notNull().references(() => ticketTypes.id, { onDelete: 'cascade' }),
  quantity:     integer('quantity').notNull(),
  sessionRef:   text('session_ref'),                     // stripe session / client correlation
  expiresAt:    timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt:    timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byExpiry: index('m_ticketing_holds_expiry_idx').on(t.expiresAt),
}));

// ── Guestlist (manual non-paid entries — union'd with tickets for the door view) ──
export const guestlist = pgTable('m_ticketing_guestlist', {
  id:         uuid('id').primaryKey().defaultRandom(),
  tenantId:   uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  eventId:    uuid('event_id').notNull(),                 // loose cross-module ref
  name:       text('name').notNull(),
  email:      text('email'),
  plusOnes:   integer('plus_ones').notNull().default(0),
  note:       text('note'),
  checkedInAt: timestamp('checked_in_at', { withTimezone: true }),
  createdAt:  timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byEvent: index('m_ticketing_guestlist_tenant_event_idx').on(t.tenantId, t.eventId),
}));
```

**Notes on the design choices:**

- **Integer cents + a currency enum, never float** — there are no money/decimal columns anywhere in the repo today (`database-layer#gaps`); this is the first. Use `integer` cents like Stripe.
- **Idempotency is dual:** `orders.idempotency_key` UNIQUE per tenant makes the anonymous create-session call safe to retry (`ON CONFLICT DO NOTHING`/`DO UPDATE`); `orders.stripe_session_id` UNIQUE is the **webhook de-dupe target** so a re-delivered `checkout.session.completed` mints tickets exactly once. This mirrors how `tenant_modules` + seed use `onConflictDoUpdate` for idempotency (`database-layer#seed`).
- **No RLS** on these tables today — isolation is the oRPC middleware + manual `WHERE tenant_id = context.tenant.id` (`database-layer#1`, `client.ts:12-19` single privileged pool). **These are money/PII tables → strongly recommend real RLS as defence-in-depth** (decided in [[05-platform-upgrades]]; flagged in §7). A forgotten `WHERE tenant_id` on an orders query is a silent cross-tenant financial leak with no DB backstop today.
- **`qrToken` vs `id`:** the sketch shows a separate `qr_token` column. The simplest design (matching `m_stream_share_links` where the PK **is** the token) is to scan on `tickets.id` directly. A separate `qr_token` lets you rotate/revoke the scannable secret without changing the row identity, and keeps the internal PK out of public URLs. **Recommend a separate `qr_token`** for tickets specifically because they're bearer instruments tied to money — privacy/rotation matters more than for a share link. (Open question §7.)

---

## 2. Anonymous-buyer checkout — end to end

The buyer has **no account and never logs in** — there is no end-user identity in the platform (`auth-tenant#4`). Everything keys off `buyerEmail` + the ticket token. This needs the **`publicTenantMutationProcedure`** rung (NEW — [[05-platform-upgrades]] gap #5): like `publicTenantProcedure` it resolves tenant from the **Host header only, never client input** (`procedures.ts:227-259`, the non-negotiable rule at `:224-225`), but it is **allowed to write** (today public procedures are read-only by convention; `orpc-layer#gaps` "ANONYMOUS BUYER GAP (blocking)"). It carries idempotency-key handling + rate limiting (neither exists today — `orpc-layer#4`).

### 2.1 Sequence diagram

```
 Visitor (no account)        events.farrago.club           Stripe            Webhook route (apps/web)         ticketing module server
 ────────────────────        ───────────────────           ──────            ─────────────────────────        ─────────────────────────
        │                            │                        │                        │                                  │
        │ 1. open event page         │                        │                        │                                  │
        │ ─────────────────────────► │                        │                        │                                  │
        │                            │ publicTenantProcedure  │                        │                                  │
        │                            │  modules.ticketing.public.listTiers(eventId)    │                                  │
        │                            │  (tenant from Host; reads m_ticketing_ticket_types + event via cross-module read §7)│
        │ ◄───────────────────────── │  tiers + prices                                 │                                  │
        │                            │                        │                        │                                  │
        │ 2. pick tier+qty, email    │                        │                        │                                  │
        │ "Buy" ───────────────────► │                        │                        │                                  │
        │                            │ publicTenantMutationProcedure (NEW)             │                                  │
        │                            │  modules.ticketing.public.createCheckout(       │                                  │
        │                            │     {eventId, tierId, qty, email, idemKey})     │                                  │
        │                            │   - tenant pinned from Host (server-side)       │                                  │
        │                            │   - INSERT order(status=pending, idemKey UNIQUE)│ ── (optional) reserve hold ─────►│
        │                            │   - packages/payments.createCheckoutSession()   │                                  │
        │                            │        metadata={tenantId, orderId}             │                                  │
        │                            │ ────────────────────────────────────────────►  │ create session                   │
        │ ◄── 3. redirect to Stripe ─│ ◄────────── session.url ───────────────────────│                                  │
        │                            │                        │                        │                                  │
        │ 4. pay on Stripe Checkout ─┼───────────────────────►│                        │                                  │
        │                            │                        │ 5. checkout.session.completed (raw body, signed)          │
        │                            │                        │ ─────────────────────► │                                  │
        │                            │                        │                        │ verify sig (packages/payments)   │
        │                            │                        │                        │ resolve tenant from metadata     │
        │                            │                        │                        │ (NOT Host) ──────────────────────►│ dispatch webhookHandler('stripe')
        │                            │                        │                        │                                  │  ┌─ TX (idempotent on session id) ─┐
        │                            │                        │                        │                                  │  │ order → paid                     │
        │                            │                        │                        │                                  │  │ atomic capacity decrement (§4)   │
        │                            │                        │                        │                                  │  │ INSERT N tickets (qrToken each)  │
        │                            │                        │                        │                                  │  └──────────────────────────────────┘
        │                            │                        │                        │                                  │  for each ticket:
        │                            │                        │                        │                                  │   QR png (qr lib)
        │                            │                        │                        │                                  │   PDF (pdf-lib, Node)
        │                            │                        │                        │                                  │   upload → private tenant-tickets
        │                            │                        │                        │                                  │   getStorageAdmin()
        │                            │                        │                        │                                  │  sendEmail(packages/email):
        │                            │                        │                        │                                  │   ticket links → buyerEmail
        │                            │                        │ ◄── 200 fast ──────────│ ◄────────────────────────────────│
        │                            │                        │                        │                                  │
        │ 6. Stripe success_url ────►│ /t/[token] (login-free; signed PDF/QR URL)      │                                  │
        │ ◄── ticket page ───────────│                        │                        │                                  │
        │ 7. also: ticket email lands in inbox with the same /t/[token] links                                             │
```

### 2.2 Step detail

1. **Browse tiers** — public read via `modules.ticketing.public.listTiers` on `publicTenantProcedure` (host-resolved, safe — `procedures.ts:227-259`). This is the existing `public.*` two-tier read pattern (`shows/server/orpc.ts:312-338`, `stream` `public.*` mirror `orpc.ts:490-529`). It cross-reads the event row (§7).
2. **Create checkout** — `publicTenantMutationProcedure` (NEW): tenant pinned server-side from Host (never trust client `tenantId`), insert `order(status='pending')` keyed on the UNIQUE `idempotencyKey` (retry-safe), then `packages/payments.createCheckoutSession({ lineItems, mode:'payment', metadata:{tenantId, orderId}, successUrl, cancelUrl })`. The merchant model (Connect vs platform-as-MoR — [[05-platform-upgrades]] gap #2) changes session params (`stripeAccount` / `payment_intent_data.application_fee_amount`) but not this flow.
3. **Redirect** to `session.url`. (Stripe-hosted Checkout — no card PCI surface in our app.)
4. **Pay** on Stripe.
5. **Webhook** — `checkout.session.completed` hits the **generic dispatcher** `apps/web/app/api/modules/[moduleSlug]/webhooks/[hookSlug]/route.ts` (NEW, [[05-platform-upgrades]] gap #4). This route **must exist physically in `apps/web`** because oRPC's `/api/orpc` handler speaks the RPC protocol and parses its own body — it cannot take a raw-body signed webhook (`orpc-layer#3`, `platform-gaps#1`, `handler.ts:54-66`). The dispatcher reads the **raw body**, verifies the signature via `packages/payments.constructWebhookEvent`, **resolves the tenant from Stripe metadata / Connect account — NOT from Host** (Host is irrelevant on a Stripe-originated request), and dispatches to the module's registered `webhookHandlers.stripe`.
6. **Mint (idempotent)** — inside one transaction keyed on `stripe_session_id` UNIQUE (so re-delivered events no-op): flip order→`paid`, **atomically decrement capacity** (§4), insert N ticket rows. Then per-ticket: generate QR (qr lib), render PDF (`pdf-lib`, **Node runtime, not edge** — modules.fm has no edge functions; `platform-gaps#3`), upload to the private `tenant-tickets` bucket via `getStorageAdmin()` (`storage/server.ts:36-45`), register an `assets` row (the core `assets` table holds arbitrary mime — `core.ts:419-436`). Finally `sendEmail` (packages/email) the ticket links to `buyerEmail`. **Return 200 fast.**
7. **Retrieve without login** — success_url → `/t/[token]` (§3); the same links also arrive by email.

**Reliability:** mint+QR+PDF+email runs **inline** in the webhook (sub-second with `pdf-lib`; `platform-gaps#4`). The ticket `status` column + a **cron sweep** (`packages/modules/scripts/vercel-json-codegen.ts:33-53` already emits cron paths; consumer route built in [[05-platform-upgrades]]) retries any ticket stuck without a PDF/email. No durable queue exists or is needed at launch.

---

## 3. Ticket delivery + retrieval WITHOUT login (the share-link token model)

This is a **direct lift of `stream`'s share link** (`stream-module#2`), the repo's proven anonymous-tokenised-access pattern.

- A ticket is reachable at a **`topLevelPage`** route, e.g. `/t/[token]` (mounted **outside** the `/tickets` mountPath, exactly as `stream` mounts `/share` outside `/music` — `manifest.ts:68-79`; codegen reserves the segment so tenant page slugs can't collide — `module-routes-codegen.ts`).
- The resolver (clone of `routes/SharePage.tsx:35-77`): resolve tenant from Host → load the ticket by `qrToken` → validate `status != 'void'/'refunded'`, cross-check `ticket.tenantId === tenant.id` → **possession of the token IS the auth** (no visibility/ownership check, like `share-links.ts:88-180`) → mint a short-TTL **signed URL** to the PDF/QR in the private bucket → render the ticket page. **All failure modes 404 identically** so token state can't be enumerated (`SharePage.tsx:42-48`).
- The copy-able/email link is synthesised from the tenant's canonical host + `/t/<token>` (mirror `shareUrlFor` — `CreateShareLinkDialog.tsx:185-197`), with the dev-tunnel `?_tenant=<slug>` fallback (`Manager.tsx:189-209`).
- **"My Tickets"** for logged-out buyers is just "save the email / re-request the link" — there is no buyer account. (A real "My Tickets" surface arrives only with member identity in [[04-memberships-module]].)

> **Important auth distinction:** the `/t/[token]` resolver calls the module's query helpers **directly, not through oRPC** (just as the share resolver does — `orpc.ts:333-340` comment). The oRPC `public.*` tier is for the live tenant site's client reads; the token resolver is an RSC route.

---

## 4. Inventory — atomic capacity, holds, expiry

- **Atomic decrement on mint.** Mint runs in a transaction (the `reorder` transaction in `shows/server/orpc.ts:264-281` is the in-repo precedent for transactional module writes). Count valid tickets vs `ticket_types.capacity` (falling back to event capacity) **inside** the TX with a conditional insert / `SELECT ... FOR UPDATE` so two concurrent webhooks can't oversell. If capacity is exceeded, the order is marked `failed` and a refund issued via `packages/payments` (Stripe already took payment — overselling is a refund problem, not a deny problem, because money moved before the webhook). When sold out, flip the **event** `status='sold_out'` (the new events status field — [[02-events-module]]) and bust `tenant:{id}:events` + `tenant:{id}:ticketing` cache tags (`shows/server/orpc.ts:74-78` busting pattern).
- **Holds (optional, recommended for high-demand drops).** On create-checkout, insert a `m_ticketing_holds` row reserving `quantity` for the tier with `expiresAt = now + N min`. Available = `capacity - sold - active_holds`. On mint, consume/delete the hold; on Stripe `checkout.session.expired`, release it.
- **Expiry sweep via cron.** A `capabilities.server.cron` job deletes `holds WHERE expires_at < now()`. The cron **codegen already exists** (`vercel-json-codegen.ts:33-53`); only the consumer route `apps/web/app/api/cron/[jobSlug]/route.ts` is missing (built once in [[05-platform-upgrades]] gap #4). The same sweep can retry stuck PDFs/emails.

> Launch can ship **without holds** (most Farrago events aren't capacity-contended) — capacity check inline at mint + refund-on-oversell is sufficient. Add holds when a high-demand drop needs them.

---

## 5. Door scanner

The scanner validates a presented QR token: load ticket by `qrToken`, scoped to event + tenant, check `status='valid'`, flip to `used`, stamp `scanned_at`/`scanned_by` (same shape as the share-link counter bump — a separate, fire-tolerant write, `share-links.ts:71-83`). Double-scan returns "already used at HH:MM". The hard question is **who is allowed to scan**, given the platform has only three roles (operator owner/editor/viewer, platform admin) and **no door-staff primitive** (`auth-tenant#gaps` "NO scanner/door-staff role primitive"; `orpc-layer#gaps` "DOOR-SCANNER … GAP").

### Option A — operator-only via `moduleProcedure('ticketing')`

Door staff get a real Supabase login + a `tenant_members` `viewer`/`editor` row; the `/scan` surface is a dashboard page gated like `/admin` (`requireUser` + role check — `admin/layout.tsx:28-45`). **Zero new platform primitives** (`auth-tenant#reuse`). **But:** giving casual door staff full Supabase dashboard accounts is heavyweight, leaks dashboard access, and is hostile to "hand the bouncer a link."

### Option B — module-owned signed scanner cookie / PIN (mirrors Farrago today) ✅ recommended

Mirror Farrago's existing `scannerAction` signed-cookie pattern (see §6): the promoter generates a **per-event scanner credential** (a signed token or short PIN) from the dashboard; door staff open a public scanner page on the tenant host, enter the PIN / follow the link, and the module sets a **signed, scoped, expiring cookie** ("scanner for event X until door close"). A new lightweight procedure validates that cookie — it's the missing rung the `auth-tenant` finding describes: "a new procedure that validates a signed per-event scanner token from a cookie/URL". No Supabase account, no dashboard access, link-shareable.

**Recommendation: B**, because it matches Farrago's existing operational model (bouncers don't have accounts), keeps scanning off the dashboard, and is the natural sibling of the share-link token philosophy already proven here. **Cost:** a small new signing util + a new procedure rung + a scanner-credential table/secret — flag for sign-off (it's a new auth primitive). Ship **A as the interim** (it needs nothing new) and upgrade to **B**. The signing util can reuse whatever `packages/payments`/secrets infra lands; the per-event credential can live in `tenant_modules.settings` or a small `m_ticketing_scanner_keys` table.

> Network note: the scanner UI should degrade gracefully on flaky venue wifi (Farrago's reality). Validation must hit the server (you can't trust client-side "valid"), so a thin offline-tolerant UX (queue scans, optimistic "checking…") is a module-UI concern, not a platform one.

---

## 6. Guestlist — union of paid tickets + manual entries

Mirror Farrago's existing guestlist exactly: the door view is the **UNION** of (a) paid attendees derived from `orders`/`tickets` for the event and (b) manual `m_ticketing_guestlist` entries (comps, press, plus-ones). Both rows expose `{name, email, status: valid|used, plusOnes?}` so the scanner/check-in list is homogeneous. Manual entries are CRUD'd from the dashboard Manager (operator `moduleProcedure`); check-in flips `checked_in_at` the same way ticket scan flips `scanned_at`. PDF export of the guestlist (Farrago ships this today) reuses the **same `pdf-lib` Node pipeline** as ticket PDFs. This is the established Manager-tab UX (`stream` 3-tab optimistic CRUD + `SortableList` — `Manager.tsx:161-246`), with an Events / Ticket-types / Orders / Guestlist+Scanner tab set.

---

## 7. Cross-module read of events data

ticketing must read `m_events_events` (event title/date/venue for tiers, the checkout page, the PDF, the guestlist). The docs forbid direct cross-module table reads (`architecture.mdx:615`), but **there is no actual mechanism** to do it via oRPC either (`orpc-layer#gaps` "CROSS-MODULE DEPENDENCY GAP"; `the-shows-module#gaps`).

- **v1 (recommended): direct cross-package Drizzle import within `packages/modules`.** All modules ship in **one package** (`packages/modules`), so `ticketing` importing `events`' table object / query helper from `../events/server/queries` **works today** with no platform change — it's the same trick the seed uses to reach module schemas (`seed.ts:319-321`) and how `schemas.ts` already barrels every table. **Govern it** with the new `dependsOn: ['events']` manifest declaration (validated at sync, enforced at `tenantModules.enable` — [[05-platform-upgrades]] gap #1) so the coupling is explicit and enable-ordering is enforced (can't enable ticketing without events). Prefer importing the **read-only query helper** (`loadEventById` analog of `loadShowById` — `shows/server/queries.ts:95-105`) over the raw table, so the seam is a function, not a schema.
- **v2 (later): a typed module-service/loader registry** — a sanctioned cross-module read API, deferred ([[05-platform-upgrades]]).

This dependency is exactly why **memberships depends on ticketing** ([[04-memberships-module]]) — the free-member-QR reuses this mint pipeline.

---

## 8. What's reusable from Farrago's existing code, and what must change

| Farrago today (Webflow + Supabase app) | modules.fm equivalent | Change required |
|---|---|---|
| **QR generation** (qrserver.com URL / lib) | qr lib, run server-side in the webhook mint flow | Re-home into `packages/modules/src/ticketing/server/`; Node runtime |
| **PDF tickets** (`pdf-lib` in a Supabase **edge function**, Deno) | `pdf-lib` in the **Node** webhook route (modules.fm has **no edge functions** — `platform-gaps#3`) | Port Deno→Node; same `pdf-lib` API; runs inline in webhook, not an edge fn |
| **Ticket email** (Resend, from edge fn) | `packages/email` (Resend prod / Mailpit dev) + module template under `ticketing/server/emails/` | New shared package ([[05-platform-upgrades]] gap #3); template is module-local |
| **PDF/QR storage** | Private `tenant-tickets` bucket (copy `0006_tenant_audio_bucket.sql`) + signed URLs (`signAudioReadUrl` clone) + core `assets` row | New bucket migration; reuse `getStorageAdmin` + 3-step register flow as-is |
| **Door scanner** (`scannerAction` signed cookie/PIN) | §5 Option B — module-owned signed scanner cookie/PIN | Re-express as an oRPC rung + signing util (new primitive); pattern transfers 1:1 |
| **Guestlist** (paid ∪ manual, PDF export) | §6 union + `m_ticketing_guestlist` + same pdf pipeline | Re-model as drizzle tables + oRPC; UX maps to the `stream` Manager tabs |
| **Events + checkout in Webflow CMS/e-commerce** | `events` module ([[02-events-module]]) + this module's Stripe checkout | Replaces Webflow wholesale — the point of the migration |
| **Stripe checkout** (Farrago's Stripe Connect for artist payouts) | `packages/payments` (Connect or platform-MoR — undecided) | New shared package ([[05-platform-upgrades]] gap #2); merchant model is the big open question |

**Net structural delta from Farrago:** the *logic* (mint → QR → PDF → email → token retrieval → scan → guestlist) ports almost 1:1; the *substrate* changes from "Supabase edge functions + direct client queries + Webflow CMS" to "Drizzle + oRPC two-tier reads + a Node webhook route + module codegen". The token-bearer philosophy Farrago uses for tickets is already the platform's `stream` share-link philosophy — the conceptual fit is unusually good.

---

## 9. Module wiring (so the scope is concrete)

Per the verified "adding a module" recipe (`the-shows-module#4`, `orpc-layer#2`, `database-layer#2`):

- `packages/modules/src/ticketing/` — `manifest.ts` (mountPath `/tickets`, pages, `topLevelPages:['t']` for `/t/[token]`, `dependsOn:['events']` NEW, `server.webhooks:['stripe']`, `server.cron:[{slug:'sweep-holds',…}]`, `schema.prefix:'m_ticketing_'`, `settings:true`), `schema.ts`, `server/{queries,orpc,loaders,webhooks,emails}.ts`, `dashboard/{Manager,Settings}.tsx`, blocks (`buy-tickets`).
- **1 line** in `registry.ts` + **1 line** in `routers.ts` (`ticketing: ticketingRouter`) + **N lines** in `schemas.ts` (one per table) + per-subpath entries in `packages/modules/package.json`.
- `pnpm modules:sync` migrates tables, upserts the catalog row, regenerates the gitignored route shim tree under `apps/web/app/s/[host]/(modules)/tickets/` + the `/t` topLevelPage + `vercel.json` cron entries. **Zero `apps/web` hand-edits for the module itself.**
- The two `apps/web` files that *do* get hand-added (webhook dispatcher, cron consumer) are **generic, one-time, shared by all paid modules** — owned in [[05-platform-upgrades]], not here.

---

## Open questions (feed [[07-open-questions]])

1. **Merchant model impact (biggest).** Per-tenant Stripe **Connect** (each promoter/community connects their own account; platform takes an application fee; cleanest for white-label; matches Farrago's existing artist-payout Connect usage) vs **platform-as-merchant-of-record** (one account; simpler; platform owns funds/tax) vs **hybrid**. This changes `createCheckoutSession` params, the webhook tenant-resolution (Connect account vs metadata), payout/refund flows, and the `tenant_stripe_accounts` schema. Decided in [[05-platform-upgrades]] — flagged here because **every line of the checkout/refund flow depends on it.**
2. **Scanner auth.** Option A (operator `moduleProcedure`, zero new primitives, heavyweight) vs Option B (module-owned signed scanner cookie/PIN, matches Farrago, **new auth primitive needing sign-off**). Recommend B; ship A interim.
3. **QR token privacy.** Scan on `tickets.id` (simplest, PK-is-token like share links) vs a **separate `qr_token`** (rotatable/revocable, keeps PK out of public URLs — recommended for bearer-instrument tickets). Also: signed-URL TTL for ticket PDFs (event-date-relative?), and whether to enforce **RLS** on the money/PII tables (`orders`/`tickets`) given the current service-role-only model has no DB backstop.
4. **Cross-module coupling.** Confirm v1 direct-import-within-`packages/modules` (governed by `dependsOn`) is acceptable, vs waiting for the v2 typed module-service registry. (Decided in [[05-platform-upgrades]].)
5. **Holds at launch?** Ship capacity-check-inline + refund-on-oversell first, add `m_ticketing_holds` + the expiry cron only when a high-demand drop needs it — confirm.
6. **`apps/web` touches.** Accept the generic webhook dispatcher + cron consumer as one-time platform plumbing (vs extending route codegen to emit them, cleaner but more work)? — owned in [[05-platform-upgrades]].
