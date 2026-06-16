# farrago-modules — Build Farrago as modules on modules.fm

> 🛑 **DESIGN LOCKED (2026-06-16). Read [`DECISIONS.md`](./DECISIONS.md) FIRST every
> session** — it supersedes the proposal docs below where they conflict (6 decisions
> changed, 3 flaws fixed, 1 new slice added). The `00-`–`07-*.md` files + `index.html` are
> the original *proposal*; `DECISIONS.md` is the agreed *design*.

> **Status: design locked, NOT started.** No code, no schema, no deploys. Next work is
> **Slice 0a** per `DECISIONS.md` §2.
>
> 📄 **Open [`index.html`](./index.html) first** (browser, self-contained, print-to-PDF
> friendly). The `/warm` entry point is [`update_01.md`](./update_01.md). Raw verified
> evidence is in [`_findings/`](./_findings/).

This is the **all-in-on-modules alternative** to the Farrago-native membership plan
researched in the other repo at `farrago-app/scratchpads/membership/`.

---

## TL;DR

> ✅ **Build Farrago's needs as three modules on modules.fm** — an `events` module
> (evolving `shows`), a `ticketing` module, and a `memberships` module — and onboard
> Farrago as a **tenant** on `events.farrago.club`. This **eliminates Webflow** for the
> events/commerce layer and yields reusable commerce modules other communities/artists
> can enable.

The module contract is a near-perfect fit (codegen mounts modules with **zero
`apps/web` edits**; `shows` is the evolve→`events` template; `stream` supplies the
storage/signed-URL/share-link patterns). **But every commercial and identity primitive
is greenfield** — so a **platform-foundations phase precedes the modules**:

| New platform work | Touches `apps/web`? | For |
|---|---|---|
| Inter-module dependencies (`dependsOn`) | No | both |
| `packages/payments` (Stripe + `DEV_STUB_STRIPE`, Connect/Billing, `tenant_stripe_accounts`, `secrets`) | No | both |
| `packages/email` (React Email + `sendEmail`) | No | both |
| Webhook + cron dispatchers | **Yes — one-time, generic** | both |
| Anonymous-buyer write tier (`publicTenantMutationProcedure`) | No | now |
| QR / PDF (module-local, in the webhook flow) | No | now |
| **End-user / member identity layer** | **Yes — substantial** | later |
| RLS + rate-limiting on money/PII | No | both |

**The work splits along Farrago's timeline:**
- **Ticketing (now)** = anonymous buyers + Stripe webhook + QR/PDF/email + scanner +
  guestlist. Achievable with contained, generic platform additions. **Full Webflow
  replacement.**
- **Memberships (later)** = recurring Stripe Billing + a member portal, gated on a new
  **end-user identity layer** — the one piece that substantially touches `apps/web`.

---

## Document index

| Doc | What's in it |
|---|---|
| [`index.html`](./index.html) | **Headline** — the visual synthesis (recommendation, fit, modules, upgrades matrix, modules-vs-native, roadmap, risks, open questions). |
| [`update_01.md`](./update_01.md) | The **`/warm` kickoff** — goal, entry state, naming, slice plan, ground rules, architectural decisions, pre-flight, handoff. |
| [`00-overview.md`](./00-overview.md) | Problem, goals, scope, the "two roads" comparison, glossary, success criteria. |
| [`01-current-architecture.md`](./01-current-architecture.md) | How modules.fm works **today**, verified `file:line` (module contract, codegen + `apps/web` boundary, oRPC tiers, tenant routing, auth, DB/storage, `shows` exemplar). |
| [`02-events-module.md`](./02-events-module.md) | Evolve `shows`→`events` (rename + migrate; add capacity/status/visibility; drop `ticketUrl`). |
| [`03-ticketing-module.md`](./03-ticketing-module.md) | The ticketing module (the "now" goal): tiers/orders/tickets, anonymous Stripe checkout → webhook → mint QR/PDF/email, `/t/[token]` retrieval, door scanner, guestlist. |
| [`04-memberships-module.md`](./04-memberships-module.md) | The memberships module (the "later" goal): the member identity layer, Stripe Billing, the member portal, free QR per event, members-only gating. |
| [`05-platform-upgrades.md`](./05-platform-upgrades.md) | **The heart** — the 8 cross-cutting platform upgrades (module-kit + infra), each with what's-missing, design, `apps/web` impact, and sign-off flag. |
| [`06-roadmap-risks.md`](./06-roadmap-risks.md) | Phased roadmap (Slices 0–6), risk register, effort, and the `apps/web`-touch ledger. |
| [`07-open-questions.md`](./07-open-questions.md) | Decisions / sign-offs for the human (with recommended defaults + a checklist). |
| `_findings/` | Raw, citation-dense architecture verification (11 areas) — the evidence base. |

---

## Build & verification standards (every implementation slice)

- **Test active changes with the `/webapp-testing` skill (installed globally) — don't guess
  functionality.** Drive the running app (Playwright), verify real flows, capture
  screenshots, read browser logs. Run under the real runtime (`pnpm dev`, Next App Router),
  never Vite.
- **Mobile-first.** All platforms supported, but **most users are on mobile** — build
  mobile-first and enhance up. **Test across breakpoints** (mobile/tablet/desktop) and keep
  everything responsive. **Use the mobile-first primitives**, especially the custom
  **`DialogDrawer`** (`packages/ui/src/components/dialog-drawer.tsx`) — dialog on desktop,
  drawer on mobile automatically (`drawerDesktop` forces the drawer everywhere). Don't
  hand-roll raw dialogs for touch surfaces; prefer existing `packages/ui` responsive
  components. (Authoritative copy of this rule lives in [`DECISIONS.md`](./DECISIONS.md) §1b.)

## The three load-bearing facts

1. **modules.fm gives Farrago everything structural for free** (multi-tenant routing,
   the module system, Drizzle, oRPC, storage + signed URLs, custom domains) and
   **nothing commercial** (no payments, email, QR/PDF, webhooks, inter-module deps, or
   buyer/member identity). The gap is the job.
2. **Ticketing needs no member accounts** — anonymous buyers + a signed ticket token —
   so it ships before the hard identity work. **Memberships require a new end-user
   identity layer** that touches `apps/web`, isolated to the final phase.
3. **Inter-module dependencies don't exist yet** — adding `dependsOn` to the module
   manifest (ticketing→events, membership→ticketing+events) is the user-flagged "clear
   win" and the first foundation slice.

## What to do next (suggested)

1. Skim [`index.html`](./index.html).
2. Answer the sign-offs in [`07-open-questions.md`](./07-open-questions.md) — especially
   the **merchant model**, the **new packages**, and the **member-auth cookie strategy**;
   these change the schema and gate Slice 0.
3. Approve the approach + roadmap in [`00-overview.md`](./00-overview.md) /
   [`06-roadmap-risks.md`](./06-roadmap-risks.md).
4. Then begin a `/warm` session at **Slice 0a** (inter-module dependencies). Nothing
   here has been implemented.

> Pairs with `farrago-app/scratchpads/membership/` (the native alternative) — see the
> pointer doc there.
