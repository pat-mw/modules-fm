# 05 — Platform Upgrades

> Cross-cutting platform work (module-kit + shared packages + the unavoidable `apps/web` plumbing) that the three Farrago modules need. This is the answer to **"what upgrades are required?"** — the modules themselves are mostly codegen; the leverage is here.
>
> Siblings: [[00-overview]] · [[02-events-module]] · [[03-ticketing-module]] · [[04-memberships-module]] · [[06-roadmap-risks]] · [[07-open-questions]]
>
> **Status: research / proposal.** Every new package, new manifest field, new procedure tier, and every `apps/web` edit below **needs explicit human sign-off** — the platform convention is *"don't invent architecture / don't add packages or top-level concepts without sign-off."* Nothing here is a fait accompli.

---

## Recommendation (read this first)

Build the upgrades in dependency order, gated by which Farrago phase needs them:

1. **`dependsOn` on the module manifest** (Upgrade 1) — the *clear win*. Small, self-contained, unblocks ticketing→events and memberships→ticketing+events, and the cross-module read it sanctions (direct Drizzle import within `packages/modules`) **already works today**. Do this first.
2. **`packages/payments` + `packages/email` + `tenant-tickets` bucket + QR/PDF** (Upgrades 2, 3, 7) — the greenfield shared infra for **ticketing-now**. Mirror `packages/domains` exactly (SDK singleton + `DEV_STUB_*`).
3. **Webhook + cron dispatcher routes** (Upgrade 4) — the *one unavoidable generic* `apps/web` edit for ticketing-now. Recommend **option B (one-time generic dispatcher routes) for v1**, migrate to **option A (route codegen emits `route.ts`) long-term**.
4. **`publicTenantMutationProcedure`** (Upgrade 5) — the anonymous-buyer write tier for ticketing-now.
5. **RLS + rate-limiting hardening** (Upgrade 8) — money/PII tables and public endpoints. Do *at least* rate-limiting before public launch.
6. **End-user / member identity layer** (Upgrade 6) — the **biggest** change, **defer to the membership phase**. It genuinely touches `apps/web` (member auth on tenant hosts) and is the highest-risk item. See [[06-roadmap-risks]].

Merchant model (Upgrade 2): **recommend per-tenant Stripe Connect as the default** for a white-label multi-tenant platform, but **do not force it** — for Farrago-the-first-tenant, a *hybrid* (platform account now, Connect later) is the pragmatic launch path. Tradeoffs below.

---

## Snapshot: what already exists vs. what's missing

The platform has a **forward-looking design baked into the types** but not the runtime. The manifest already declares `server.webhooks: string[]` and `server.cron: {slug, schedule}[]` (`packages/db/src/schema/core.ts:85-126`), and the docs sketch `apps/web/app/api/modules/[moduleSlug]/webhooks/[hookSlug]/route.ts` + `apps/web/app/api/cron/[jobSlug]/route.ts` (`architecture.mdx:396-401`) — but **only the cron *codegen* half exists** (`vercel-json-codegen.ts:33-54` emits `/api/cron/<slug>.<cronSlug>` into `vercel.json`), and the *consuming route handlers do not exist on disk* (only `api/orpc/[[...orpc]]` and `api/debug-trace`). `webhooks` is type-only — no codegen, no handler, it only renders a dashboard badge (`capability-badges.tsx:13-19`).

So the upgrade work is: **finish the half-built seams the platform already anticipates**, plus three genuinely greenfield shared packages (payments, email, QR/PDF) and one genuinely new concept (member identity).

```
                       ticketing-now              membership-later
                    ┌──────────────────┐       ┌──────────────────┐
 (1) dependsOn  ────┤ ticketing→events │───────┤ memb→ticketing   │
 (2) payments   ────┤ checkout/webhook │───────┤ Billing/subs     │
 (3) email      ────┤ ticket emails    │───────┤ welcome/renewal  │
 (4) webhook+cron───┤ Stripe → mint    │───────┤ invoice.paid     │
 (5) public-mut ────┤ anon checkout    │       │ (members authed) │
 (7) qr/pdf     ────┤ ticket PDF       │───────┤ free member QR   │
 (8) rls+rate   ────┤ harden money/PII │───────┤ harden member PII│
 (6) member auth    │       —          │═══════┤ THE BIG ONE      │
                    └──────────────────┘       └──────────────────┘
                       ↑ build now                ↑ defer
```

---

## Upgrade 1 — Inter-module dependencies (`dependsOn`)

**The user's flagged "clear win."** Ticketing must read events; memberships must read ticketing + events.

### What's missing today

There is **no dependency mechanism anywhere**. A grep for `depends|requires|dependsOn|needs|requiredModules|peerModules` over `packages/module-kit/src`, `packages/modules/src`, and `core.ts` returns **zero** matches in type/manifest code. Confirmed in:

- `Manifest` (`packages/module-kit/src/types.ts:144-160`) — no dependency field.
- `ModuleCapabilities` (`packages/db/src/schema/core.ts:85-126`) — no dependency field.
- `ModuleExport` (`packages/module-kit/src/types.ts:195-213`) — no dependency field.
- The registry (`packages/modules/src/registry.ts:29-34`) and all codegen do **no** dependency resolution, ordering, or validation between modules.

Nothing prevents enabling `ticketing` for a tenant that hasn't enabled `events`. The runtime route guard only checks the *single* slug: `tenant.enabledModules.includes('<slug>')` (`module-routes-codegen.ts:297-310`), and `moduleProcedure(slug)` only checks a `tenant_modules` row for *that one* slug (`procedures.ts:190-217`).

### Proposed design

**(a) Declare it.** Add an optional field to `ModuleCapabilities` in `core.ts:85` (so it persists into the `modules.capabilities` JSONB and is readable without importing `packages/modules`) and surface it on `Manifest`:

```ts
// packages/db/src/schema/core.ts — ModuleCapabilities
dependsOn?: string[]                       // v1: bare slugs
// or richer: { slug: string; minVersion?: number }[]   // v2
```

Recommend **bare slugs for v1** (versioned deps add cycle/satisfiability complexity we don't need yet; module `version` is only bumped on breaking block-schema changes anyway).

**(b) Validate at sync.** `pnpm modules:sync` (`packages/modules/scripts/sync.ts:96-174`) already walks `MODULE_REGISTRY` and snapshots capabilities. Add a validator (sibling to `check-module-routes.ts:58-112`'s manifest invariants) that asserts: every declared `dependsOn` slug **exists** in `MODULE_REGISTRY`, and the dependency graph is **acyclic** (DFS cycle detection over the registry). Wire it into a fourth CI drift check or fold it into `check-module-routes`. This catches `ticketing dependsOn: ['events']` where `events` was renamed/removed.

**(c) Enforce at enable-time.** The per-tenant enable path is core `tenantModules.enable` (lives in `packages/orpc`). Critically, **`packages/orpc` cannot import `packages/modules`** (it would close a dependency cycle — same reason `packages/db/src/schema/index.ts` re-exports core only, `index.ts:1-21`). So the enable path must read the dependency graph from the **`modules.capabilities` JSONB column** (which sync already populated), *not* from the TS registry. On enable:

- Read `capabilities.dependsOn` for the target slug from the `modules` catalog row.
- For each dep, check the tenant has an enabled `tenant_modules` row.
- **Either cascade-enable** the deps (with the same transaction) **or refuse** with a clear error. Recommend **refuse-with-clear-error for v1** (cascade-enable surprises operators and complicates billing/settings); revisit if UX demands it.

**(d) Route-guard awareness (optional, defence-in-depth).** Extend the generated root-layout guard so that for a module with `dependsOn`, it also asserts the deps are enabled — else `notFound()`. Lower priority than (c) since enable-time enforcement already prevents the bad state; this just hardens against a partially-disabled tenant.

### The sanctioned cross-module read pattern

The dependency *declaration* governs an actual data-access path. Two tiers:

- **v1 — direct cross-package Drizzle import within `packages/modules`.** All modules ship in **one package** (`@modules-fm/modules`), so `ticketing` importing `events`' tables (`import { events } from '../events/schema'`) **works today** with zero new platform machinery — exactly how the seed reaches module tables via relative import (`seed.ts:319-321`) and how `m_stream_tracks` FKs `m_stream_albums` *within* a module (`stream/schema.ts:114-116`). The doc rule *"modules never reference another module's tables directly"* (`architecture.mdx:615`) is what `dependsOn` **governs** — the declaration makes the coupling visible, enforced at enable-time, and intentional rather than a silent reach. Cross-module **FKs** are technically possible (drizzle-kit will emit them) but create a hard migration-ordering coupling; recommend the **loose-uuid-reference pattern** (like `cover_asset_id`, `shows/schema.ts:24-27`) for cross-module references, with integrity enforced at the module CRUD layer, *plus* the `dependsOn` guarantee that the referenced module is present.
- **v2 — typed module-service / loader registry (or oRPC self-call).** A sanctioned API where `ticketing` calls a typed `events.getById(tenantId, id)` service rather than reaching into the table. Cleaner boundary, but more machinery. **Defer to sign-off**; v1 direct import is sufficient for ticketing-now.

| | Touches `apps/web`? | Phase | Sign-off |
|---|---|---|---|
| `dependsOn` + sync validation + enable enforcement | **No** | ticketing-now | **Yes** (new manifest concept) |

---

## Upgrade 2 — `packages/payments` (Stripe)

### What's missing today

**100% greenfield.** A repo-wide grep of every `package.json` for `stripe|...` returns nothing. No `packages/payments`. The `tenants` table has **no** Stripe/Connect/customer/subscription fields (`core.ts:441-451`). The oRPC handler binds `@orpc/server/fetch`'s `RPCHandler` (`handler.ts:54-66`) which speaks oRPC's own RPC wire protocol and parses the body itself — **structurally unable to take a raw-body Stripe webhook** (which needs the raw bytes for HMAC signature verification). So webhooks must be a dedicated Next route handler (Upgrade 4), not an oRPC procedure.

### Proposed design

**New shared `packages/payments`, mirroring `packages/domains` exactly** — a thin SDK wrapper + dev stub gated by an env flag (`DEV_STUB_STRIPE`, following the `VERCEL_TOKEN`/`DEV_STUB_VERCEL` precedent at `packages/env/src/server.ts:30-37`). Justified by `monorepo.mdx:671` *"extract when a second module/consumer appears"* — ticketing (checkout) **and** memberships (subscriptions) are both consumers.

Exports (copy the lazy-singleton pattern from `getStorageAdmin()`, `packages/db/src/storage/server.ts:35`):

- **Client:** `getStripe()` singleton.
- **Checkout:** `createCheckoutSession(...)` — one-time *and* subscription mode.
- **Connect:** `createConnectAccount`, `createAccountLink`, `getAccountStatus`.
- **Billing:** `createBillingPortalSession`, subscription helpers.
- **Webhooks:** `constructWebhookEvent(rawBody, sig, secret)` — used by the Upgrade-4 dispatcher.

**Env** (extend the zod schemas + `turbo.json` `globalPassThroughEnv`): `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CONNECT_CLIENT_ID`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (to both `client` and the explicit `runtimeEnv` map in `client.ts`), `DEV_STUB_STRIPE`.

**New core tables** (both merchant models need tenant-scoped Stripe state):

- `tenant_stripe_accounts` — `tenant_id` PK → `tenants.id` cascade, `stripe_account_id`, `charges_enabled`, `details_submitted`. Core table (not module-owned) because it's a *tenant* property shared across ticketing + memberships.
- The **documented secrets table** keyed `(tenant_id, module_slug, key)` for per-tenant API keys (referenced in the brief as *documented but not yet built*). Hosts e.g. a tenant's own Stripe restricted key if a tenant brings their own account.

### The merchant model — present all three even-handedly

**This decision shapes the `tenant_stripe_accounts` schema and every `createCheckoutSession` call. Do NOT pick for the team.**

| Model | How it works | Fees | Legal / compliance | Complexity | Future artist merch/music |
|---|---|---|---|---|---|
| **(a) Per-tenant Stripe Connect** | Each community/artist connects their own Stripe account; platform takes an *application fee* | Connect fees + app fee | **Cleanest for white-label** — each tenant is merchant of record, owns their funds, tax, refunds, chargebacks | Highest — onboarding UX (account links), per-tenant account status checks, webhook tenant-resolution by Connect account | **Best** — naturally extends to artists selling merch/music (likely strategic end-state) |
| **(b) Platform-as-merchant of record** | One platform Stripe account; platform owns all funds | Lowest (single account, standard fees) | Platform owns funds + tax/VAT/compliance + refunds + chargebacks for *every* tenant — heavy operational + legal burden as you scale | Lowest — one account, no onboarding | Limited — platform is on the hook for every sale |
| **(c) Hybrid** | Platform account *now* (for Farrago, the first tenant); Connect *later* | Mixed | Platform owns funds for early tenants, migrates to Connect | Medium — build Connect-ready abstractions but run platform-merchant first | Migrates cleanly to (a) |

**Recommendation (default, not a mandate):** For a *white-label multi-tenant platform* the strategic end-state is **(a) per-tenant Connect** — it matches the existing tenant-isolation posture (every table carries `tenant_id`), keeps the platform off the hook for each tenant's funds/tax, and is the only model that cleanly enables future **artist merch/music sales**. **But for launching Farrago-as-the-first-tenant, (c) hybrid is the pragmatic path:** platform-as-merchant now (no Connect onboarding to block launch), with `createCheckoutSession` / webhook code written *Connect-ready* (tenant resolved from metadata, not hardcoded) so flipping to Connect later is config, not rewrite. **Defer the final call to [[07-open-questions]].**

> ⚠️ Webhooks resolve tenant from **Stripe metadata / the Connect account**, NOT from the `Host` header — see Upgrade 4. This is the one place the "tenant from Host" rule (`procedures.ts:224-225`) does **not** apply.

| | Touches `apps/web`? | Phase | Sign-off |
|---|---|---|---|
| `packages/payments` + `tenant_stripe_accounts` + secrets table | No (env only) | ticketing-now (one-time), memberships-later (subscriptions) | **Yes** (new package + new core tables + merchant model) |

---

## Upgrade 3 — `packages/email` (React Email + sender)

### What's missing today

**Designed in docs, unbuilt.** `README.md:48` lists `packages/email` as existing — **drift**; `ls packages/email` → no such directory. The canonical docs are honest: `monorepo.mdx:480` *"Status: planned, not yet implemented"*; `getting-started.mdx:254` *"Not yet implemented … planned for bootstrap update_15/16."* The only code reference is a stub: `members.invite` throws `notImplemented('members.invite — requires @modules-fm/email …')` (`members.ts:46`). Mailpit on `:54324` catches **only** Supabase Auth (GoTrue) mail — there is **no application-level `sendEmail()`**.

### Proposed design

Build to the existing spec (`monorepo.mdx:477-498`): new shared `packages/email` with a **React Email layout + a single `sendEmail()`** (Resend in prod, Mailpit/SMTP `:54324` in dev). The shared package provides the layout + sender; **modules provide their own templates** under `packages/modules/src/<slug>/server/emails/` (`monorepo.mdx:646`) — e.g. ticketing's ticket-delivery + receipt emails, memberships' welcome/renewal. Explicitly **not** for auth emails (GoTrue owns those). Env: `RESEND_API_KEY`, `EMAIL_FROM`.

This **also unblocks the existing `members.invite` stub** — a nice side-benefit beyond Farrago.

| | Touches `apps/web`? | Phase | Sign-off |
|---|---|---|---|
| `packages/email` + module templates | No (env only) | ticketing-now (ticket emails) | **Yes** (new package) |

---

## Upgrade 4 — Webhook + cron dispatchers (the unavoidable generic `apps/web` edits)

This is the **single hardest dependency for ticketing** — without it there is no way to confirm payment → mint a ticket.

### What's missing today

- oRPC **cannot** take raw-body signed webhooks (`handler.ts:54-66`; RPC protocol parses the body). The only oRPC route handler is `api/orpc/[[...orpc]]` (`route.ts:14-18`).
- The architecture-spec'd `apps/web/app/api/modules/[moduleSlug]/webhooks/[hookSlug]/route.ts` **does not exist** (`architecture.mdx:399`). `server.webhooks` is type-only — no codegen, no handler (`capabilities.server.webhooks` only renders a badge, `capability-badges.tsx:16`).
- The cron **codegen exists** (`vercel-json-codegen.ts:33-54` → `/api/cron/<slug>.<cronSlug>`) but its **consumer `apps/web/app/api/cron/[jobSlug]/route.ts` does not** (`vercel.json` `crons` is `[]`; the codegen comment refers to the handler in future tense, `vercel-json-codegen.ts:30-31`).

### Proposed design

**Webhook dispatcher** — ONE generic handler `apps/web/app/api/modules/[moduleSlug]/webhooks/[hookSlug]/route.ts` that:

1. Reads the **raw body**.
2. Verifies the Stripe signature via `packages/payments` `constructWebhookEvent`.
3. **Resolves the tenant from Stripe metadata / the Connect account — NOT from `Host`** (the webhook origin is Stripe, not the tenant subdomain). This is the deliberate exception to the host-only rule.
4. Dispatches to a **module-registered webhook handler**.

Extend `module-kit` so modules export `webhookHandlers: Record<hookSlug, (event, ctx) => Promise<void>>` (mirroring how routers are wired via the server-only `routers.ts`, not the client-facing `index.ts`). Add **webhook codegen paralleling the cron codegen** so `server.webhooks` finally materializes.

**Cron dispatcher** — the missing consumer `apps/web/app/api/cron/[jobSlug]/route.ts` that parses `<slug>.<job>`, authenticates the Vercel cron secret, and dispatches to the module's registered cron handler. Useful for ticket-mint retries and membership renewal sweeps.

### Option A vs Option B (be adversarial here)

| | Approach | Pros | Cons |
|---|---|---|---|
| **A** | Extend the **route codegen** to emit `route.ts` handlers (like it emits `page.tsx`/`layout.tsx`) | Keeps `apps/web` **pristine** — even webhooks/cron become codegen-owned, gitignored, GENERATED_HEADER-guarded; perfectly consistent with the "zero apps/web hand-edits" invariant | More work; `route.ts` codegen is a genuinely new codegen target (today codegen emits only page/layout/loading/error, `module-routes-codegen.ts:103-276`); the codegen would need to wire dispatch + sig-verify boilerplate |
| **B** | **One-time generic dispatcher routes** hand-authored in `apps/web` (the two files above) | Fast; the routes are **generic** (parameterized by `[moduleSlug]`/`[hookSlug]`/`[jobSlug]`) — written once, then **every** module contributes webhooks/cron purely via the registry with **no further `apps/web` edits**; matches the documented design | Two hand-authored files in `apps/web` — a real (if one-time and generic) exception to "don't touch apps/web" |

**Recommendation: B for v1, A long-term.** B is the smallest path to a working ticketing flow, and because the routes are fully generic + parameterized, the "no per-module apps/web edits" goal still holds after the one-time addition. Migrate to A once the dispatch contract is stable, to restore the pristine-`apps/web` invariant. **Both need sign-off** because both touch `apps/web` (A via a new codegen target that *writes* to `apps/web`; B via two hand-authored files).

> Every `apps/web` edit must be called out and justified (project ground rule). **These two dispatcher routes are the *only* `apps/web` edits ticketing-now requires, they are generic and one-time, and they are unavoidable because route handlers must physically exist in the app** (oRPC can't serve raw-body webhooks).

| | Touches `apps/web`? | Phase | Sign-off |
|---|---|---|---|
| Webhook dispatcher + webhook codegen | **Yes** (generic, one-time) | ticketing-now | **Yes** |
| Cron dispatcher (completes half-built seam) | **Yes** (generic, one-time) | ticketing-now (retries) / memberships-later (renewals) | **Yes** |

---

## Upgrade 5 — Anonymous-buyer write tier (`publicTenantMutationProcedure`)

### What's missing today

The procedure ladder has **no unauthenticated-but-tenant-scoped MUTATION tier**. `publicProcedure` → `authedProcedure` (Supabase user) → `tenantProcedure` (operator via `x-tenant-id` + `tenant_members`) → `moduleProcedure(slug)` (`procedures.ts:51-217`), with `publicTenantProcedure` (no auth, tenant from Host) used **only for reads** by convention (`procedures.ts:227-259`). An anonymous ticket buyer with no account cannot call a tenant-scoped mutation. There are **no anonymous writes anywhere in the repo** — every write goes through an authed `tenantProcedure`/`moduleProcedure`. There is also **no idempotency or rate-limit precedent** (Upgrade 8).

### Proposed design

Add a new rung **`publicTenantMutationProcedure`** that:

- Resolves the tenant **from the `Host` header only** (reuse `parseHost` + `resolveTenant`, `procedures.ts:236-243`) — **never** from client input (`procedures.ts:224-225`).
- **Allows writes**, with the tenant_id pinned server-side via the service-role `db` (exactly how `publicTenantProcedure` pins tenancy for reads — `database` findings confirm this is the safe pattern: safety comes from server-side tenant pinning + input validation, not RLS).
- Requires an **idempotency key** on every mutation (e.g. unique constraint + `ON CONFLICT` on the orders table — the database findings flag that no idempotency pattern exists yet, so this establishes it).
- Is **rate-limited / abuse-guarded** (Upgrade 8).

Used by: ticketing's checkout-session creation and any anonymous claim/reserve. The door scanner is a separate concern (a module-owned signed scanner cookie/PIN mirroring Farrago's `scannerAction`, or `tenant_members` viewer) — see [[03-ticketing-module]].

| | Touches `apps/web`? | Phase | Sign-off |
|---|---|---|---|
| `publicTenantMutationProcedure` | No (`packages/orpc`) | ticketing-now | **Yes** (new procedure tier + write convention) |

---

## Upgrade 6 — End-user / member identity layer (the big one — *does* touch `apps/web`)

**The single biggest platform gap.** Defer to the membership phase. See [[04-memberships-module]] for the module side and [[06-roadmap-risks]] for sequencing/risk.

### What's missing today

There is **no end-user/fan/member identity at all**. Every authenticated identity is a tenant **operator** (`tenant_members` owner/editor/viewer) or a platform admin (`profiles.isPlatformAdmin`). Confirmed across the whole tree:

- Tenant microsites are **deliberately public** — the layout *explicitly* does not mount `AuthProvider` and never reads auth state (`apps/web/app/s/[host]/layout.tsx:36-38`).
- Auth cookies are set on `modules.fm` / `localhost` **root host only**; middleware refreshes sessions **only on root hosts** and actively **blocks `/login`, `/signup`, `/auth`** on tenant hosts by redirecting to `/` (`middleware.ts:61-68,116-135`). A member logging into `events.farrago.club` literally has nowhere to log in and no cookie domain that survives.
- `publicTenantProcedure` carries **no member/user** (`TenantContextExtras.member` is optional, absent for public visitors — `context.ts:64-73`).
- RLS policies (where documented) key on `tenant_members.user_id = auth.uid()` — i.e. operators, never fans (`architecture.mdx:624-633`).

### Proposed design (genuine `apps/web` work — justified because the membership UX lives on the tenant site)

1. **Member accounts distinct from `tenant_members`.** Members are Supabase Auth users who are **NOT** tenant operators — distinguish by a **membership row** (`m_memberships_members(tenant_id, user_id/email)`), *not* a `tenant_members` row. Do **not** reuse `tenant_members` (that means "operator"). Open question (sign-off): same `auth.users` table distinguished by row presence, vs. a separate auth instance — recommend **same `auth.users`, distinguished by the membership row** (one GoTrue), accepting the operator-vs-fan collision risk.
2. **Member auth served on tenant hosts.** Two options:
   - **(i) Root-hosted login + cross-subdomain cookies** — member logs in at `modules.fm` (or `farrago.club`), cookie scoped to share across `*.farrago.club`. Keeps one login surface; needs cookie-domain config + middleware changes.
   - **(ii) Per-tenant member auth surface** — the microsite hosts its own `/login`. Requires un-blocking `/login` on tenant hosts (`middleware.ts:116-122`) for member routes.
   - Recommend **(i) for custom-domain tenants** (cleaner cookie story), but this is a **sign-off decision** — see [[07-open-questions]].
3. **Middleware refresh on tenant hosts** — currently runs only on root hosts (`middleware.ts:133-135`). Members need session refresh on the tenant host.
4. **Auth-aware microsite layout** — the `s/[host]` layout must read member auth (today it deliberately does not, `layout.tsx:36-38`). This is a real edit to the "don't touch apps/web" perimeter (`s/[host]/layout.tsx` is hand-authored, not codegen — see the codegen boundary in the registry findings).
5. **New member procedure tier** — resolve tenant from Host (like `publicTenantProcedure`) **+ verify a member session**. Distinct from `authedProcedure` (which assumes an operator path with `x-tenant-id`).

> **This is the most invasive upgrade and the one that most strongly violates "don't touch apps/web."** It is justified *only* because the membership UX (My Tickets, member portal, free QR) lives on the tenant site, and there is no codegen seam to inject auth into the microsite layout. **It must be its own sign-off and its own stacked PR series, gated behind the membership phase.** None of ticketing-now needs it (anonymous buyers work via Upgrade 5).

| | Touches `apps/web`? | Phase | Sign-off |
|---|---|---|---|
| Member identity + member auth on tenant hosts + auth-aware microsite layout + member procedure tier | **Yes (significant)** | memberships-later | **Yes (highest scrutiny)** |

---

## Upgrade 7 — QR / PDF utility

### What's missing today

**Greenfield** — no `qrcode`/`pdf-lib`/`pdfkit` in any `package.json`, no generation code. modules.fm has **no edge functions** (`supabase/functions/` does not exist; `edge_runtime` is enabled but unused) — so Farrago's current Supabase-edge-fn approach (Deno + pdf-lib + qrserver + Resend) is a **foreign pattern** here.

### Proposed design

**Module-local in ticketing first** (extract to `packages/pdf` only if memberships also need it — `monorepo.mdx:671` "extract on second consumer"). Put QR (a small QR lib) + PDF (`pdf-lib`, **Node runtime, not edge**) generation inside `packages/modules/src/ticketing/server/`, run **inside the webhook mint flow** (Upgrade 4): Stripe `checkout.session.completed` → mint ticket row(s) → generate QR → render PDF → upload to a **private `tenant-tickets` Supabase bucket** → email a signed-URL link.

**Reuse storage wholesale.** Add a private `tenant-tickets` bucket via the **same hand-authored Drizzle SQL migration recipe** as `0006_tenant_audio_bucket.sql` (`public=false`, no select policy, signed-URL reads). Upload via `getStorageAdmin()` (`storage/server.ts:35`); serve via signed URLs like `signAudioReadUrl`. The QR token model reuses the **stream share-link pattern verbatim** (`stream/schema.ts:167-221`): random-UUID PK *is* the bearer token (~122 bits, not enumerable), validated by a public no-auth resolver that bumps a counter (`share-links.ts:1-60`) — maps 1:1 to "scan QR → validate ticket → mark used."

> ⚠️ Buckets are created by **hand-authored SQL migrations**, which is a prod-schema change — **flag for the human; don't auto-apply** (project ground rule).

| | Touches `apps/web`? | Phase | Sign-off |
|---|---|---|---|
| QR/PDF (module-local) + `tenant-tickets` bucket migration | No (module + `packages/db` SQL) | ticketing-now | **Yes** (bucket migration is prod schema) |

---

## Upgrade 8 — RLS + rate-limiting hardening

### What's missing today

- **No RLS on any application/module table.** Despite `architecture.mdx:617-635` documenting "RLS as a second line of defence," repo-wide there is **zero** `ENABLE ROW LEVEL SECURITY` and `CREATE POLICY` only on `storage.objects` (`0002`/`0006`). Isolation is **app-layer only**: one privileged `DATABASE_URL` pool (`client.ts:12-19`, no per-request JWT/`SET ROLE`) + manual `WHERE tenant_id = context.tenant.id` in every query. **A single forgotten `eq(table.tenantId, …)` in a new query is a silent cross-tenant leak.**
- **No rate limiting anywhere** (`architecture.mdx:983`'s "rate-limit domains.add" is aspirational — no code). No idempotency pattern, no abuse guard.

### Proposed design

Money/PII tables (`m_ticketing_orders`, `m_ticketing_tickets`, `m_memberships_subscriptions`, member PII) **raise the stakes**. Recommend, in priority order:

1. **Rate-limit the public endpoints** (checkout creation, member signup) **before public launch** — this is the most urgent gap; the anonymous-buyer tier (Upgrade 5) is exposed and unprotected. Add a rate-limit primitive (e.g. token bucket keyed by IP + tenant); follow the local-first convention (a no-op/in-memory stub in dev).
2. **Idempotency** on order/ticket inserts (unique key + `ON CONFLICT`) — folded into Upgrade 5.
3. **Real RLS for the new money/PII tables** — recommend adding it as genuine defence-in-depth, *or* explicitly and consciously **accept app-only scoping** (documented decision). Note the cost: real RLS requires moving off the single service-role connection (a per-request JWT/role-scoped connection + session-context plumbing — `set_config`/`current_setting`, none of which exists today). This is a meaningful workstream; flag for sign-off whether it's in scope or a deliberate deferral. See [[06-roadmap-risks]].

| | Touches `apps/web`? | Phase | Sign-off |
|---|---|---|---|
| Rate-limiting public endpoints | No (`packages/orpc`/middleware) | ticketing-now (before launch) | **Yes** |
| RLS for money/PII tables (or accept app-only) | No (SQL migrations) | ticketing-now / memberships-later | **Yes** (decision + workstream) |

---

## Summary table — all upgrades

| # | Upgrade | Touches `apps/web`? | Needed for | Sign-off |
|---|---|---|---|---|
| 1 | Inter-module deps (`dependsOn`) — *clear win* | **No** | ticketing-now | **Yes** |
| 2 | `packages/payments` + `tenant_stripe_accounts` + secrets table + merchant model | No (env only) | ticketing-now + memberships-later | **Yes** |
| 3 | `packages/email` (React Email + sender) | No (env only) | ticketing-now | **Yes** |
| 4a | Webhook dispatcher + webhook codegen | **Yes** (generic, one-time) | ticketing-now | **Yes** |
| 4b | Cron dispatcher (completes half-built seam) | **Yes** (generic, one-time) | ticketing-now + memberships-later | **Yes** |
| 5 | `publicTenantMutationProcedure` (anonymous-buyer writes) | No (`packages/orpc`) | ticketing-now | **Yes** |
| 6 | **End-user / member identity layer** | **Yes (significant)** | memberships-later | **Yes (highest scrutiny)** |
| 7 | QR/PDF utility + `tenant-tickets` bucket | No (module + SQL) | ticketing-now | **Yes** (bucket = prod schema) |
| 8 | RLS + rate-limiting hardening | No (orpc/middleware/SQL) | ticketing-now (rate-limit) / later (RLS) | **Yes** |

**Net `apps/web` footprint:** exactly **two generic one-time dispatcher routes** for ticketing-now (Upgrade 4), and the **member-auth surface** for memberships-later (Upgrade 6). Everything else is new shared packages, `packages/orpc`, `packages/modules`, `packages/db` SQL, or env — **zero per-module `apps/web` edits** (pure codegen), preserving the platform invariant.

---

## Platform open questions (feed [[07-open-questions]])

1. **Merchant model:** per-tenant Connect (default for white-label) vs platform-as-MoR vs hybrid (pragmatic launch)? Shapes `tenant_stripe_accounts` + every checkout call + webhook tenant-resolution.
2. **`dependsOn` enforcement at enable-time:** cascade-enable deps, or refuse-with-error? (Recommend refuse for v1.) And confirm reading the graph from `modules.capabilities` JSONB (since `packages/orpc` can't import `packages/modules`).
3. **Cross-module reads:** accept v1 direct Drizzle import within `packages/modules` (works today, governed by `dependsOn`), or invest in v2 typed module-service registry now? Cross-module **FKs** (hard migration ordering) vs loose-uuid references?
4. **Webhook/cron dispatchers:** option B (one-time generic routes) for v1 then A (route codegen emits `route.ts`) — or jump straight to A? Both touch `apps/web`.
5. **Reliability of mint → QR → PDF → email:** inline in the webhook (simplest, fine at low volume) vs deferred via the cron-sweep retry over a ticket `status` column vs a durable job runner (Inngest/Trigger.dev)? Decides whether the cron handler is built now.
6. **Member identity:** same `auth.users` (distinguished by membership row) vs separate auth instance? Root-hosted login + cross-subdomain cookies vs per-tenant member auth surface? This is the biggest `apps/web` decision.
7. **RLS for money/PII tables:** implement real RLS (requires moving off the single service-role connection + new session-context plumbing — a real workstream) or consciously accept app-only `tenant_id` scoping as is done for all current tables?
8. **Rate-limiting primitive:** which mechanism (in-memory dev stub + Upstash/Redis prod?), and is it ready before any public checkout/signup endpoint ships?
9. **Doc drift to fix alongside:** `README.md:48` (email exists), `architecture.mdx:396-401` (webhook/cron handlers exist), `architecture.mdx:617-635` (RLS exists) — all claim things that don't exist on disk.
