# 00 — Overview: Farrago as modules on modules.fm

> **Research / proposal only.** No code, no schema, no deploys. The headline is
> [`index.html`](./index.html); the `/warm` entry point is [`update_01`](./update_01.md);
> the evidence base is [`_findings/`](./_findings/).

---

## Problem

Farrago is an event promoter / artist community. Today it runs ticketing on **Webflow
e-commerce** (events live in a Webflow CMS; ticket orders flow through a webhook to a
Supabase edge function that mints QR tickets, renders PDFs, and emails them; a door
scanner + guestlist sit on top). It wants to **eliminate the Webflow dependency** for
the events/commerce layer and add a **paid membership tier** (monthly subscriptions,
member login, one free QR per event, "My Tickets").

modules.fm is a multi-tenant white-label microsite platform (Next.js 15, Drizzle,
oRPC, Supabase) where every feature ships as a self-contained **module**. It's geared
toward artists today, but the infrastructure suits communities/promoters too. **The
proposal: build Farrago's needs as modules and onboard Farrago as a tenant.**

## Goals

- **Now (the Webflow replacement):** an events database, ticket checkout, QR tickets,
  ticket emails, a door scanner, and a per-event guestlist — all in-house.
- **Near future:** paid monthly memberships, recurring payments, member login, one free
  QR per event, and "My Tickets".
- **As reusable modules** in the platform shell — registered via codegen, behaving like
  `shows`/`stream`, **without editing `apps/web`** beyond a small set of generic,
  one-time platform additions.
- **Farrago as a tenant** served on `events.farrago.club` (custom subdomain); its
  broader marketing site stays in Webflow for now (full-site migration is explicitly
  **out of scope** — it would need marketing modules first).

## Scope (and non-goals)

| In scope | Out of scope (for now) |
|---|---|
| `events` module (evolve `shows`) | Migrating Farrago's marketing pages off Webflow |
| `ticketing` module (checkout, QR, PDF, email, scanner, guestlist) | A general marketing/CMS module set |
| `memberships` module (subscriptions, member portal) | Artist merch / music sales (enabled later by per-tenant payments) |
| Platform upgrades the above require (see [[05-platform-upgrades]]) | Multi-seller box-office / multi-user-per-tenant (queued separately) |
| Farrago onboarded as a tenant on a subdomain | Picking the merchant-of-record model (deferred — present options) |

## The shape (all-in on modules)

```
        events.farrago.club  (Farrago = a tenant on modules.fm)
                 │
   ┌─────────────┴───────────────────────────────────────────────┐
   │  TENANT MICROSITE (apps/web shell, codegen-mounted modules)   │
   │   /events  (events module)   /tickets · /t/[token] · /scan    │
   │                              (ticketing module)               │
   │   /members · /join           (memberships module — later)     │
   └───────┬───────────────────────────────┬──────────────────────┘
           │ oRPC (modules.<slug>.*)        │ Stripe webhook (generic dispatcher)
           ▼                                ▼
   ┌──────────────────────┐      ┌──────────────────────────────────┐
   │  MODULES (new)       │      │  PLATFORM UPGRADES (new)          │
   │  events (evolve shows)│ dep │  inter-module dependsOn           │
   │  ticketing ──────────┼─────▶│  packages/payments (+DEV_STUB)    │
   │  memberships ────────┼─────▶│  packages/email                   │
   └──────────────────────┘ dep  │  webhook + cron dispatchers       │
                                  │  publicTenantMutationProcedure    │
   reuse as-is: Drizzle (m_*_* + │  member identity layer (later)    │
   tenant_id), storage (signed   │  QR/PDF · RLS · rate-limit        │
   URLs, private buckets), oRPC   └──────────────────────────────────┘
   tiers, codegen, custom domains
```

## Two roads — modules vs Farrago-native

This workstream is the **alternative** to the Farrago-native plan researched in
`farrago-app/scratchpads/membership/` (a pointer lives there). Even-handed comparison:

| Axis | All-in on modules (this plan) | Farrago-native (the other plan) |
|---|---|---|
| Webflow | **Eliminated** for events/commerce (in-house events DB + checkout) | Kept as events CMS + marketing front door |
| Reusability | **Reusable** across communities/artists (white-label) | Farrago-only, single-tenant |
| Stack | **Modern** (Drizzle + oRPC + module contract; one deploy) | Existing Next 14 + Supabase edge + Stripe Connect |
| Tech reuse | Port Farrago's QR/PDF/email/scanner + Stripe-Billing model, **rewritten** to drizzle/oRPC | Reuse the existing edge pipeline + Connect ~as-is |
| Upfront cost | **Higher** — payments/email/webhooks/deps/identity all greenfield platform work | Lower — most infra already exists in farrago-app |
| Strategic value | **High** — a commerce platform other tenants use; clean separation | Tactical — ships Farrago's tier fastest |
| Biggest risk | The end-user/member identity layer (touches `apps/web`) | Webflow coupling + the unverified existing Stripe webhooks |

**Framing:** modules = the **strategic platform investment** (and the only path that
truly kills Webflow + scales to other communities); native = the **tactical
Farrago-only fix**. The ticketing half of the modules plan is achievable with
contained platform additions; the memberships half carries the one substantial
platform change (member identity). See [[06-roadmap-risks]] for how the phasing
de-risks this.

## Glossary

- **Module** — a self-contained feature pack (`packages/modules/src/<slug>/`):
  blocks + routes + oRPC + `m_<slug>_*` tables + per-tenant settings + dashboard.
  Registered via codegen; mounted in the shell without editing `apps/web`.
- **Tenant** — a microsite (artist or, here, a community/promoter), resolved from the
  Host header; served on a subdomain or custom domain.
- **Operator vs end-user** — today every account is a tenant **operator**
  (`tenant_members`). An **end-user/member** (a fan who logs into the microsite) does
  **not exist** in the platform — the memberships module must introduce it.
- **oRPC procedure ladder** — `publicProcedure → authedProcedure → tenantProcedure →
  moduleProcedure(slug)`, plus `publicTenantProcedure` (no auth, tenant from Host).
- **Codegen** (`pnpm modules:sync`) — turns module manifests into the route shims,
  `vercel.json`, and catalog rows; the shell stays untouched.
- **Merchant of record** — whose Stripe account collects the money (per-tenant Connect
  vs platform). Deferred decision — see [[05-platform-upgrades]], [[07-open-questions]].

## Success criteria

1. A Farrago visitor buys a ticket on `events.farrago.club` **with no account**, and
   receives a scannable QR + PDF by email — minted reliably from a verified Stripe
   webhook, stored in a private bucket.
2. Door staff scan tickets at `/scan`; organisers see a per-event guestlist
   (paid + manual) — matching Farrago's current door ops.
3. Events, tickets, scanner, and guestlist are **modules** enabled per-tenant, wired by
   codegen, with **zero per-module `apps/web` edits**.
4. (Later) A member subscribes (Stripe Billing), logs into the microsite, claims one
   free QR per event, and sees "My Tickets" — with membership status driven by
   subscription webhooks.
5. Tenant isolation holds throughout (every table `tenant_id`-scoped; new money/PII
   tables get RLS); cloud services are stubbed in dev so `pnpm dev` works credential-free.
6. **No Webflow dependency** remains for Farrago's events/commerce layer.

## How to read this set

- [`index.html`](./index.html) — the visual synthesis (start here).
- [[update_01]] — the `/warm` kickoff (slice plan, ground rules, pre-flight).
- [[01-current-architecture]] — how modules.fm works today (verified `file:line`).
- [[02-events-module]] · [[03-ticketing-module]] · [[04-memberships-module]] — the
  per-module designs.
- [[05-platform-upgrades]] — the cross-cutting platform work (the heart of the plan).
- [[06-roadmap-risks]] — phased roadmap, risk register, effort, `apps/web`-touch ledger.
- [[07-open-questions]] — decisions for the human (with recommended defaults).
- `_findings/` — raw, citation-dense architecture verification.
