# 06 — Phased roadmap, risk register, effort

> Sequencing, risks, and rough sizing for building Farrago as modules. Slice detail is
> in [[update_01]]; cross-cutting design in [[05-platform-upgrades]]; per-module designs
> in [[02-events-module]] / [[03-ticketing-module]] / [[04-memberships-module]].

---

## Phasing principle

Ordered by **unblocking**, mirroring `stream`'s mocked-first cadence for risky payment
slices (design doc → mocked UI → real Stripe → webhook/QR/email). **Slice 0 (platform
foundations) is the keystone** — the three modules can't function without it. The
**ticketing path (Slices 0–4) delivers Farrago's entire Webflow replacement**;
**memberships (Slices 5–6)** add recurring revenue but carry the one substantial
`apps/web` change (member identity).

```
 0 Platform foundations      1 events      2 ticketing      3 scanner/      4 ticketing   5 member       6 memberships
 (deps,payments,email,        (evolve       checkout+mint    guestlist       polish        identity       (subs+portal)
  webhook/cron,buyer tier)     shows)        +QR+PDF+email    +inventory                    layer (apps/web)
 ──■───────────────────────────■─────────────■────────────────■──────────────■──────────────■──────────────■──▶
   KEYSTONE (mostly platform)   data          the "now" goal — Webflow replacement           the "later" goal
```

## Roadmap

| # | Slice | Lands | Touches `apps/web`? | Needs sign-off | Rough size |
|---|---|---|---|---|---|
| **0a** | Inter-module deps | `dependsOn` on capabilities+manifest; sync cycle/existence validation; enable-time cascade/refuse; cross-module read path | No (module-kit + orpc core) | **Yes** (new manifest concept) | **M** |
| **0b** | `packages/payments` | Stripe singleton + `DEV_STUB_STRIPE`; checkout/Connect/Billing helpers; `tenant_stripe_accounts` + `secrets` table; env | No | **Yes** (new package + merchant model) | **M–L** |
| **0c** | `packages/email` | React Email + `sendEmail` (Resend/Mailpit); module-template convention | No | **Yes** (new package) | **S–M** |
| **0d** | Webhook + cron dispatchers | generic `/api/modules/[slug]/webhooks/[hook]` + `/api/cron/[jobSlug]` routes + webhook codegen | **Yes** (one-time, generic) | **Yes** (apps/web edit) | **M** |
| **0e** | Anonymous-buyer tier | `publicTenantMutationProcedure` (idempotency + rate-limit); private `tenant-tickets` bucket | No (orpc core + a bucket migration) | minor | **S–M** |
| **1** | events module | evolve `shows`→`events` (rename + migrate; add `capacity`/`status`/`visibility`; drop `ticketUrl`); Farrago tenant + `events.farrago.club` | No (codegen) | confirm rename | **M** |
| **2** | ticketing: checkout + mint | tiers/orders/tickets; buy-tickets → Stripe Checkout → webhook → mint (QR+PDF→bucket) → email; `/t/[token]` retrieval | No (uses 0d dispatcher) | No | **L** |
| **3** | ticketing: scanner + guestlist | `/scan` (QR validate; operator + scanner-cookie roles); guestlist union; inventory/holds + expiry cron | No (codegen + uses 0d cron) | scanner-auth choice | **M** |
| **4** | ticketing: polish | refunds, sold-out/capacity states, orders/tiers Manager, receipts | No | No | **M** |
| **5** | member identity layer | member accounts (≠ operators); member auth on tenant hosts; middleware refresh on tenant hosts; auth-aware microsite layout; member procedure tier | **Yes** (middleware + `s/[host]` layout) | **Yes** (biggest change) | **L** |
| **6** | memberships module | subscriptions (Stripe Billing) + lifecycle webhooks→status; member portal (events, free QR, My Tickets, manage); members-only gating | No (uses 0d + Slice 5) | trial/grace policy | **L** |

**MVP for "now" = Slices 0–4** (events + full ticketing). **"Later" = Slices 5–6**
(memberships). Sizes are indicative for one experienced full-stack dev: S ≈ ≤2d,
M ≈ 3–5d, L ≈ 1–2wk. Slice 0 is front-loaded platform work; budget it generously.

## `apps/web`-touch ledger (the "don't touch apps/web" guardrail)

Per-module surfaces touch **zero** `apps/web` (codegen owns `app/s/[host]/(modules)/`,
gitignored). The plan touches `apps/web` in exactly **two** places, both justified:

| Where | Slice | Why it's unavoidable | Why it's acceptable |
|---|---|---|---|
| `app/api/modules/[slug]/webhooks/[hook]/route.ts` + `app/api/cron/[jobSlug]/route.ts` | 0d | Stripe needs a raw-body route outside oRPC; route handlers are a deferred codegen capability | **Generic + one-time** — already in the documented design; after it, modules add handlers via the registry. (Alt: extend codegen to emit `route.ts` — keeps `apps/web` pristine, more work.) |
| `middleware.ts` (refresh on tenant hosts) + `app/s/[host]/layout.tsx` (auth-aware) + a member login surface | 5 | Members log in **on the tenant site**, which is deliberately public today | **Generic platform capability** (any tenant gets member accounts), not Farrago-specific; isolated to the memberships phase and scoped carefully before commit |

Everything else (events/ticketing data, checkout, scanner, guestlist, member portal
UI) is module code + the two new shared packages.

## Risk register

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | **Member identity layer** is bigger than expected (touches middleware + microsite layout + cookie domains) | High | High | Isolate to Slice 5; ship all of ticketing (anonymous-buyer) first; spike the cookie-domain strategy before committing; treat as a standalone platform capability |
| R2 | **Webhook reliability** (Stripe → mint → QR/PDF → email) — partial failures, retries, duplicates | Med | High | Idempotency keyed on Stripe event id; persist event + ticket-intent synchronously, do heavy work after 200; cron-sweep retry over a `status` column (Slice 0d/3) |
| R3 | **Merchant model undecided** blocks schema (Connect vs platform) | High (until answered) | Med | Design `packages/payments` + `tenant_stripe_accounts` to accommodate all three; force the decision at Slice 0b sign-off ([[07-open-questions]]) |
| R4 | **Inter-module coupling** (ticketing↔events, membership↔ticketing) gets messy without governance | Med | Med | `dependsOn` mechanism (0a) + v1 direct-import-within-`packages/modules` (works today), evolve to a typed module-service API |
| R5 | **Anonymous public writes** (checkout) abused/spammed — no rate-limiting exists anywhere | Med | Med | `publicTenantMutationProcedure` with idempotency + rate-limit (0e); Stripe is the money boundary regardless |
| R6 | **No RLS on app tables** — a forgotten `WHERE tenant_id` leaks across tenants (money/PII now at stake) | Med | High | Add real RLS for new ticketing/membership tables; code-review every query; consider a JWT-scoped connection ([[05-platform-upgrades]]) |
| R7 | **"Don't invent architecture" friction** — payments/email/deps/identity all need sign-off | High | Low-Med | This workstream is a proposal; [[07-open-questions]] front-loads the sign-offs before any code |
| R8 | **`shows`→`events` rename** breaks existing shows data / live tenants | Low (little data) | Med | Data migration script (rename table + slug + mount); flag prod migration for the human; verify no live tenant depends on `/shows` |
| R9 | **QR/PDF on Vercel Node** (vs Farrago's Supabase edge fn) — runtime differences | Low | Low | pdf-lib runs on Node serverless; run inside the webhook flow; reuse storage signed-URL pattern |
| R10 | **Custom-domain verification** (`events.farrago.club`) depends on DNS + the domains reconciler cron (which may be unwired) | Low | Low | Use `addDomain`/`verifyDomain` (exists); confirm the reconcile cron is wired (0d gives us the cron consumer anyway) |
| R11 | **Doc/code drift** in modules.fm docs (webhook/cron handlers "documented but absent", RLS "claimed but absent", etc.) misleads implementers | Med | Low | All drift catalogued in `_findings/`; treat code as source of truth; fix docs as part of the work |

## Effort summary

- **Slice 0 (platform foundations):** the bulk of the *new platform* investment — deps,
  payments, email, dispatchers, buyer tier. **M–L each; ~3–5 weeks combined.** This is
  the price of "all-in on modules" and the difference vs the native plan.
- **Slices 1–4 (events + ticketing = the "now" goal):** **~3–4 weeks** once Slice 0
  lands. Delivers the full Webflow replacement.
- **Slices 5–6 (memberships = "later"):** **~3–4 weeks**, dominated by the member
  identity layer (Slice 5). The one phase with substantial `apps/web` work.

**Reads as:** a meaningful platform build (Slice 0) that, once paid down, makes Farrago
ticketing and *every future tenant's* commerce cheap — then ticketing and memberships
are "just modules." Contrast the native plan, which ships Farrago faster but builds
nothing reusable and keeps Webflow.
