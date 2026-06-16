# update_01 — farrago-modules workstream kickoff

> 🛑 **DESIGN HAS BEEN LOCKED — read [`DECISIONS.md`](./DECISIONS.md) FIRST.** It records
> the decisions made in the 2026-06-16 grill session and **supersedes any conflicting
> recommendation below.** This kickoff is the *proposal*; `DECISIONS.md` is what we
> *decided* (6 changes, 3 flaws fixed, 1 new slice). Session log: [`update_02.md`](./update_02.md).

> **This update is the workstream kickoff. It captures the plan; later updates record execution.**
> It proposes building **Farrago** (an event promoter / artist community) entirely as
> **modules on modules.fm** — an `events` module (evolving `shows`), a `ticketing`
> module, and a `memberships` module — plus the platform upgrades they require.
> **This is research/proposal only: no code, no schema, no deploys have been made.**
> Several items need explicit human sign-off (see Open questions + Architectural decisions).
>
> **Headline deliverable:** [`index.html`](./index.html) (open in a browser). Detailed
> design lives in the companion docs [`00-overview`](./00-overview.md) →
> [`07-open-questions`](./07-open-questions.md). Raw verified evidence is in
> [`_findings/`](./_findings/).

## Goal

Recreate everything Farrago needs — **now**: an events database, ticket checkout,
QR tickets, ticket emails, a door scanner, and a per-event guestlist (replacing its
current Webflow events + e-commerce); **near future**: paid monthly memberships,
recurring payments, member login, one free QR per event, and "My Tickets" — as
**modules in this platform**, with Farrago onboarded as a normal **tenant** served on
a custom subdomain (e.g. `events.farrago.club`). Eliminate Farrago's Webflow
dependency for the events/commerce layer. **Do not edit `apps/web`** except for a
small set of generic, reusable, unavoidable platform additions (the webhook + cron
dispatchers, and — only in the memberships phase — member auth on tenant hosts).

This is the **all-in-on-modules alternative** to the Farrago-native plan researched in
the other repo (`farrago-app/scratchpads/membership/`). See [[00-overview]] §"Two
roads" for the comparison.

## Entry state

- **Branch cut point:** `main` @ `834bd44` ("Merge PR #94 — docs drift-update 2026-05-19").
- **Local stack:** assume `supabase status` must be checked; `supabase start` if down.
- **Module set today** (`packages/modules/src/registry.ts:29-34`): `hero`, `links`,
  `shows`, `stream`. `shows` is the full-feature exemplar; `stream` is the biggest
  (storage / signed-URL / share-link precedents).
- **Reserved mount paths today** (`packages/modules/src/mount-paths.ts:20-24`):
  `/music`, `/share`, `/shows`. Evolving `shows`→`events` frees `/shows` and reserves
  `/events`; `ticketing` reserves `/tickets`; `memberships` reserves `/members` (and a
  top-level `/t/[token]` for ticket retrieval, `/scan` for the door scanner — both via
  `topLevelPages`, single-owner-segment enforced).
- **The stubs/gaps this workstream will touch (all verified — `file:line` in
  [[01-current-architecture]] / `_findings/`):**
  - No payments anywhere — no Stripe, no `packages/payments`, no `tenant_stripe_accounts`,
    no `secrets` table (the per-`(tenantId,moduleSlug,key)` secrets table is documented
    intent only — `architecture.mdx:982`).
  - No `packages/email` (README/docs reference it; it does not exist on disk;
    `members.invite` is a `notImplemented` stub blocked on it — `packages/orpc/src/routers/members.ts:46`).
  - No QR/PDF libs or code.
  - No webhook runtime: `ModuleCapabilities.server.webhooks` is type-only with no
    codegen/handler; the documented `apps/web/app/api/modules/[slug]/webhooks/[hook]/route.ts`
    does **not** exist. Cron codegen writes `vercel.json` but its
    `apps/web/app/api/cron/[jobSlug]/route.ts` consumer does **not** exist.
  - No inter-module dependency mechanism — no `dependsOn` on `ModuleCapabilities`
    (`packages/db/src/schema/core.ts:85-126`) or `Manifest`; registry/codegen do no
    dependency resolution.
  - No anonymous-buyer write tier (oRPC ladder: `publicProcedure → authedProcedure →
    tenantProcedure → moduleProcedure`; `publicTenantProcedure` is read-only by convention).
  - **No end-user/member identity at all** — every identity is a tenant operator;
    microsites are public; auth cookies only on the root host; middleware blocks login
    on tenant hosts; `apps/web/app/s/[host]/layout.tsx` deliberately reads no auth.
  - `shows` carries only an external `ticketUrl` (`packages/modules/src/shows/schema.ts:57`)
    — the seam ticketing replaces.

## Naming

| Module | Slug | Mount path | Top-level pages | Tables (prefix) | Notes |
|---|---|---|---|---|---|
| events | `events` (evolve `shows`) | `/events` (was `/shows`) | — | `m_events_*` (was `m_shows_*`) | rename + data migration; user chose evolve-in-place |
| ticketing | `ticketing` | `/tickets` | `/t/[token]` (ticket retrieval), `/scan` (door scanner) | `m_ticketing_*` | depends on `events` |
| memberships | `memberships` | `/members` | `/join` (signup/checkout) | `m_memberships_*` | depends on `ticketing` + `events`; needs the member-identity layer |

All slugs/mount-paths must pass `RESERVED_MOUNT_PATHS` (write-time reservation) and the
three CI drift checks (`modules:check-mount-paths` / `check-vercel-json` /
`check-module-routes`).

## Slice plan

Ordered by **unblocking**, not difficulty. Slice 0 is the platform foundation that the
modules sit on; ticketing (the "now" goal) is Slices 1–4; memberships (the "later"
goal) is Slices 5–6. Mirror `stream`'s mocked-first cadence for the risky payment
slices (design doc → mocked UI → real Stripe → webhook/QR/email). One stacked PR per
slice. Full detail + risks/effort in [[06-roadmap-risks]]; cross-cutting design in
[[05-platform-upgrades]].

| # | Slice | What it lands | Unblocks |
|---|---|---|---|
| 0a | **Inter-module deps** | `dependsOn` on `ModuleCapabilities` + `Manifest`; sync-time cycle/existence validation; enable-time cascade/refuse in `tenantModules.enable` (graph read from `modules.capabilities` JSONB); route-guard awareness; sanctioned cross-module read (v1 = direct cross-package Drizzle import within `packages/modules`) | ticketing→events, membership→ticketing |
| 0b | **`packages/payments`** | Stripe SDK singleton + `DEV_STUB_STRIPE` (mirror `packages/domains`); `createCheckoutSession` (one-time + subscription), Connect + Billing helpers, `constructWebhookEvent`; core `tenant_stripe_accounts` + documented `secrets` table; `STRIPE_*` env | all checkout/billing |
| 0c | **`packages/email`** | React Email layout + `sendEmail` (Resend prod / Mailpit dev); module-template convention; unblocks `members.invite` | ticket emails, receipts, membership mail |
| 0d | **Webhook + cron dispatchers** | generic `apps/web/app/api/modules/[slug]/webhooks/[hook]/route.ts` (raw body, sig-verify, tenant from Stripe metadata, dispatch to module-registered handler) + webhook codegen; the missing `apps/web/app/api/cron/[jobSlug]/route.ts` consumer | Stripe webhooks, async jobs |
| 0e | **Anonymous-buyer tier** | `publicTenantMutationProcedure` (host-resolved, writes allowed, idempotency, rate-limit) + private `tenant-tickets` bucket | public ticket checkout |
| 1 | **events module** | evolve `shows`→`events`: rename, add `capacity`/`status`/`visibility`, drop `ticketUrl`, keep everything else; Farrago tenant + `events.farrago.club`; enable `events` | ticketing, membership |
| 2 | **ticketing — checkout + mint** | tiers/orders/tickets schema; buy-tickets block/route → Stripe Checkout → webhook → mint (QR+PDF→`tenant-tickets`) → ticket email; `/t/[token]` retrieval | the Webflow-replacement core |
| 3 | **ticketing — scanner + guestlist** | `/scan` door scanner (QR validate; operator + signed scanner-cookie roles); per-event guestlist (paid + manual union); inventory/holds + expiry cron | door ops parity with Farrago today |
| 4 | **ticketing — polish** | refunds, capacity/sold-out states, dashboard Manager (orders/tiers), receipts | production-ready ticketing |
| 5 | **member identity layer** | member accounts (≠ tenant operators); member auth on tenant hosts; middleware refresh on tenant hosts; auth-aware microsite layout; member procedure tier | memberships |
| 6 | **memberships module** | subscriptions (Stripe Billing) + lifecycle webhooks→status; member portal (upcoming events, free QR per event, My Tickets, manage subscription); members-only/exclusive gating | recurring revenue |

**Dependencies:** Slice 0 precedes everything. 1 precedes 2–4 and 6. 2 precedes 3,4,6
(membership free-QR reuses the mint pipeline). 5 precedes 6 and is the only slice that
substantially edits `apps/web`.

## Ground rules carried forward

From `.claude/commands/warm.md:148-156` and prior workstreams (`shows-module/`,
`stream/`, `mvp-surfaces/`):

- **Tenant isolation is non-negotiable** — every table carries `tenant_id` (NOT
  `ownerId`) with `ON DELETE CASCADE`; every query filters by `context.tenant.id`; RLS
  is defence-in-depth, oRPC is primary. New money/PII tables should get **real RLS**
  (today no app table has it — [[05-platform-upgrades]]).
- **Local-first** — stub cloud in dev so `pnpm dev` works with no creds. Add
  `DEV_STUB_STRIPE` mirroring `DEV_STUB_VERCEL`; email goes to Mailpit (`:54324`) in dev.
- **Don't invent architecture / ask before adding packages or top-level concepts** —
  so `packages/payments`, `packages/email`, the `dependsOn` manifest field, the new
  procedure tiers, the member-identity layer, and the webhook/cron dispatcher routes
  **all need explicit human sign-off**. This workstream proposes; it does not assume.
- **Don't touch `apps/web` beyond codegen + thin re-exports** — every place this plan
  touches `apps/web` is called out and justified as generic/one-time (the webhook +
  cron dispatchers in Slice 0d; the member-auth layer in Slice 5). Per-module surfaces
  touch zero `apps/web` (pure codegen under `app/s/[host]/(modules)/`, gitignored).
- **Module table → barrel → registry wiring** — schema in
  `packages/modules/src/<slug>/schema.ts` re-exported via `schemas.ts`; router in
  `server/orpc.ts` registered in `routers.ts`; +1 line in `registry.ts`; per-subpath
  entries in `packages/modules/package.json`; new packages added to
  `apps/web/next.config.ts` `transpilePackages`.
- **Cache tags** `tenant:{id}:<module>[:detail]` + `revalidateTag` on every mutation.
- **Small verified increments; stacked PRs** (branch off previous slice, rebase after
  parent merges); commits named `farrago-modules: update_NN — <title>`.
- **Match runtimes when verifying** (Next App Router via `pnpm dev`, not Vite).
- **Schema** = drizzle-kit migrations (`db:generate`/`db:migrate`) + hand-authored SQL
  for buckets/RLS; **flag prod migrations for the human** — don't auto-apply.

## Architectural decisions (load-bearing — several need sign-off)

1. **All-in on modules** (not a fork, not a native Farrago app). Farrago is a tenant;
   its events/commerce/membership ship as reusable modules other communities/artists
   can also enable. Strategic platform play vs the tactical Farrago-native fix.
2. **Evolve `shows`→`events` in place** (user decision) — rename slug/mount/table +
   migrate; keep the whole shows pattern; add `capacity`/`status`/`visibility`; drop
   `ticketUrl`.
3. **Modules own their data; ticketing depends on events; memberships depend on
   ticketing+events** — formalized via a new `dependsOn` mechanism (Slice 0a). v1
   cross-module reads = direct Drizzle import within `packages/modules` (all modules
   ship in one package), governed by the dependency declaration.
4. **Anonymous-buyer ticketing needs no member accounts** — checkout via a new
   `publicTenantMutationProcedure`; tickets keyed to email + a signed token (stream's
   share-link model); QR/PDF in a private bucket. This is why **ticketing ships before
   the member-identity layer**.
5. **Memberships require a new end-user identity layer** that DOES touch `apps/web`
   (member auth on tenant hosts) — the single biggest platform change, isolated to
   Slice 5 and clearly flagged. **Needs sign-off.**
6. **Webhooks/cron are generic platform plumbing** — one set of dispatcher routes
   (Slice 0d), after which modules contribute handlers via the registry with no further
   `apps/web` edits. (Long-term alternative: extend route codegen to emit `route.ts`.)
7. **Merchant-of-record model is DEFERRED** (per user) — present per-tenant Stripe
   Connect / platform-as-MoR / hybrid even-handedly; design `packages/payments` and
   `tenant_stripe_accounts` to accommodate all three; pick a default at sign-off. See
   [[05-platform-upgrades]] + [[07-open-questions]].
8. **Reuse Farrago's logic, adapt to the stack** — the QR/PDF/email pipeline, scanner,
   guestlist, and the Stripe-Billing data model port over, but must be rewritten to
   drizzle + oRPC + the module contract (not copied).

## Open questions

The full list (with recommended defaults) is in [[07-open-questions]] and surfaced in
[`index.html`](./index.html). The decision-blocking ones:

- **Merchant model** (per-tenant Connect vs platform-as-MoR vs hybrid) — shapes
  `packages/payments` + `tenant_stripe_accounts` + checkout params.
- **Where member auth cookies live** (root-hosted login + cross-subdomain cookies vs a
  per-tenant member auth surface) — shapes the Slice 5 identity layer.
- **Webhook/cron: extend codegen to emit `route.ts` vs one-time generic dispatcher
  routes in `apps/web`** — both honor "no per-module apps/web edits"; B is faster.
- **Inter-module reads: pragmatic direct import (v1) vs a typed cross-module service
  API (v2)** — and whether `dependsOn` enforcement cascades-enable or refuses.
- **Sign-off to add `packages/payments` + `packages/email`** (the "don't invent
  architecture" rule requires it).
- **One workstream dir vs per-module dirs** — kept as one (`farrago-modules/`) for now;
  split into `events/`,`ticketing/`,`memberships/` if scope balloons (precedent: both
  exist — `stream/` is one dir, `shows-module/` was split out).

## Pre-flight for the next session

```bash
cd /Users/patmw/dev/modules-fm
git status && git rev-parse --short HEAD          # confirm clean tree / base SHA
supabase status || supabase start                  # local Postgres/Auth/Storage/Mailpit
pnpm install --frozen-lockfile
pnpm typecheck
pnpm -F @modules-fm/modules modules:check-mount-paths
pnpm -F @modules-fm/modules modules:check-vercel-json
pnpm -F @modules-fm/modules modules:check-module-routes
# read this kickoff + the design docs 00..07 + skim _findings/ before writing code
```

## State

`complete — workstream stood up (research/proposal).` Next concrete work is **Slice 0a
(inter-module dependencies)** once the human signs off on the approach + the new
packages + the merchant model. Nothing has been implemented; the design docs + the HTML
presentation are the deliverable.

## For the next session

Start at [[00-overview]] for the shape and the "two roads" comparison, then
[[05-platform-upgrades]] (the bulk of the new work) and [[06-roadmap-risks]] for the
slice detail. The three modules ([[02-events-module]], [[03-ticketing-module]],
[[04-memberships-module]]) describe the per-module designs. Everything is grounded in
`_findings/` (verified `file:line` against the modules.fm codebase as of `834bd44`).
**Do not begin Slice 0 until the human has answered the merchant-model and
new-package sign-off questions in [[07-open-questions]]** — those change the schema. The
ticketing path (Slices 1–4) is fully unblocked by Slice 0 and delivers Farrago's
current Webflow-replacement; memberships (Slices 5–6) additionally require the
`apps/web`-touching member-identity layer, which is the one piece to scope carefully
before committing.
