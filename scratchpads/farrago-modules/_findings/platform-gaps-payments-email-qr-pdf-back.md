# PLATFORM GAPS — payments, email, QR/PDF, background jobs/webhooks, env, storage

## Summary
All five Farrago-blocking cross-cutting capabilities are confirmed absent from the modules-fm codebase: there is zero Stripe/payments/checkout/billing code, no `packages/email` (README/docs reference it but it does not exist on disk and is explicitly "planned, not yet implemented"), no QR/PDF generation, and no background-job/queue/webhook-ingestion runtime. The platform DOES have a forward-looking design baked into the module manifest type (`ModuleCapabilities.server` declares `orpc`, `webhooks: string[]`, and `cron: {slug, schedule}[]`) and the architecture doc sketches the matching route handlers (`apps/web/app/api/modules/[moduleSlug]/webhooks/[hookSlug]/route.ts` and `apps/web/app/api/cron/[jobSlug]/route.ts`) — but only the cron half is partially wired: `vercel-json-codegen.ts` already emits cron paths into `vercel.json` from manifests, yet the consuming route handler does not exist and `vercel.json` crons is `[]`. The webhook capability is type-only with NO codegen and NO route handler. Storage is well-established (private/public Supabase buckets created via hand-authored Drizzle SQL migrations, service-role admin client `getStorageAdmin()`, three-step signed-upload + signed-read flow) and is directly reusable for QR/PDF artifacts. Email in dev is Mailpit on :54324 but that only catches Supabase Auth (GoTrue) mail; application-level email has no sender at all. The oRPC `/api/orpc` handler uses `@orpc/server/fetch`'s RPC protocol and is structurally unsuitable for Stripe webhooks (raw body + signature verification), so webhooks MUST be a dedicated Next route handler, not an oRPC procedure.

## Doc/code drift
- README.md:48 lists 'packages/email - email templates/sender' as an existing package, but packages/email does not exist on disk (confirmed by ls and by monorepo.mdx:480 / getting-started.mdx:254 which both say 'not yet implemented').
- getting-started.mdx:131 includes `email` in the `mkdir -p packages/{...,email}` bootstrap and the package list, implying it exists; it is only planned.
- monorepo.mdx:442 states the shows module 'Depends on: ... email, domains' — shows cannot depend on a package that does not exist and does not import it.
- architecture.mdx:399-400 documents `apps/web/app/api/modules/[moduleSlug]/webhooks/[hookSlug]/route.ts` and `apps/web/app/api/cron/[jobSlug]/route.ts` as part of the App Router layout, but neither route handler exists in apps/web (only api/orpc, api/debug-trace, and (platform)/auth/callback are present).
- packages/modules/scripts/vercel-json-codegen.ts:30-32 comments that emitted cron paths are 'the same convention the apps/web/app/api/cron/[jobSlug]/route.ts handler will consume' — the codegen is committed and CI-gated but the consuming route handler is not implemented (cron seam is half-built).
- The Manifest/ModuleCapabilities.server type declares a `webhooks: string[]` capability (packages/db/src/schema/core.ts:563) but, unlike `cron`, NO codegen or route handler materializes it — it is purely type-level today.
- monorepo.mdx:597 shows a sample module package.json with `@modules-fm/email: workspace:*` as a dependency — not resolvable today.

## Detailed findings
## 1. PAYMENTS — entirely greenfield

**Confirmed: zero payments code anywhere.** A repo-wide `grep` of every `package.json` for `stripe|resend|qrcode|pdf-lib|pdfkit|nodemailer|react-email|inngest|trigger.dev|pg-boss|bullmq` returns nothing (excluding node_modules + `.claude/worktrees`). No `packages/payments`. The `tenants` table (packages/db/src/schema/core.ts:441) has NO Stripe/Connect/customer/subscription/account fields. monorepo.mdx explicitly states the deferral.

- **Where payments should live:** a new shared `packages/payments` package. Precedent: `packages/domains` is exactly this shape — a thin SDK wrapper (Vercel client + dev stub, `DEV_STUB_VERCEL`) consumed by oRPC/modules. monorepo.mdx#future-packages line 671 literally says: "No `@modules-fm/payments`, `@modules-fm/storage` yet — extract when a second module/consumer appears." Membership (subscriptions) + ticketing (checkout) are two consumers, so the extraction is justified now. The package should hold: a singleton Stripe client (mirroring `getStorageAdmin()` singleton pattern at packages/db/src/storage/server.ts), typed helpers (`createCheckoutSession`, `createConnectAccount`, `createAccountLink`, `constructWebhookEvent`), and a dev stub.

- **Per-tenant Stripe Connect vs platform-as-merchant:** Both models need new tenant-scoped DB columns/tables (e.g. `tenant_stripe_accounts` keyed by `tenant_id`, holding `stripe_account_id`, `charges_enabled`, `details_submitted`). Connect (each Farrago promoter connects their own account; platform takes application fee) is the natural fit for a multi-tenant white-label platform and matches the existing tenant-isolation posture (every module table carries `tenant_id`, RLS-enforced). Platform-as-merchant is simpler but commingles funds. Recommendation captured in reuseForFarrago.

- **Webhooks do NOT fit oRPC.** The `/api/orpc/[[...orpc]]/route.ts` handler binds `@orpc/server/fetch`'s `RPCHandler` (packages/orpc/src/server/handler.ts:55-67) which speaks oRPC's own RPC wire protocol and parses the body itself. Stripe webhooks require the raw request body for HMAC signature verification (`stripe.webhooks.constructEvent(rawBody, sig, secret)`) at a fixed URL with Stripe's own JSON shape. This MUST be a dedicated Next route handler. The architecture doc already anticipates the exact path: `apps/web/app/api/modules/[moduleSlug]/webhooks/[hookSlug]/route.ts` (architecture.mdx:399, labeled "module-owned webhooks (not used by MVP modules)") — but this directory/file DOES NOT EXIST. The only `route.ts` files present are `api/orpc/[[...orpc]]`, `api/debug-trace`, and `(platform)/auth/callback`.

## 2. EMAIL — `packages/email` does not exist (drift)

**Confirmed absent.** `ls packages/email` → No such file or directory. README.md:48 lists "`packages/email` - email templates/sender" as if it exists (DRIFT). The canonical docs are honest about it:
- getting-started.mdx:254 — "`packages/email` ... _Not yet implemented as of 2026-05-06; planned for bootstrap update_15/16._"
- monorepo.mdx:480 — "**Status: planned, not yet implemented.** As of 2026-05-06 there is no `packages/email/` directory on disk."

The only code reference is a stub: `packages/orpc/src/routers/members.ts:46` throws `notImplemented('members.invite — requires @modules-fm/email (update_15) and invite token table')`.

**How email works in dev today:** Supabase local ships Mailpit on `http://127.0.0.1:54324` (supabase/config.toml `[inbucket]` block — name preserved for back-compat, container is Mailpit per monorepo.mdx:498). This catches ONLY Supabase Auth (GoTrue) emails (signup confirm, magic link, reset). In local dev `enable_confirmations = false` so even those aren't sent on signup (getting-started.mdx:438). **There is no application-level `sendEmail()` at all.**

**Intended design (from monorepo.mdx:477-498):** `packages/email/` with React Email templates + a single `send.ts` `sendEmail()` (Resend in prod, Mailpit/SMTP in dev). Module-specific templates live INSIDE the module: `packages/modules/src/<slug>/server/emails/` (monorepo.mdx:646). The shared package provides layout + sender; modules provide templates. Explicitly NOT for auth emails (GoTrue owns those via `[auth.email.smtp]`).

## 3. QR + PDF GENERATION — nothing exists

No `qrcode`, `pdf-lib`, `pdfkit`, etc. in any package.json. No generation code. This is greenfield.

**Where it should run (Next 15 / Vercel + Supabase):** The reliable path is a **server-side step inside the ticketing webhook flow**, not a request-time render. Flow: Stripe `checkout.session.completed` webhook → mint ticket row(s) → generate QR (a small QR lib or the qrserver.com URL approach Farrago uses today) → render PDF (pdf-lib works in Node serverless; runs on Vercel Node runtime, NOT edge) → upload PDF to a **private Supabase bucket** via the existing `getStorageAdmin()` service-role client → email a signed-URL link (or attach). This reuses the storage infra wholesale (packages/db/src/storage/server.ts `getStorageAdmin`, `createSignedUrl`/`signAudioReadUrl` pattern, TTL guidance already documented). 

**Contrast with Farrago today:** Farrago runs this in a Supabase Edge Function (Deno) using pdf-lib + qrserver + Resend. modules-fm has `[edge_runtime] enabled = true` in supabase/config.toml AND `supabase/functions/` DOES NOT EXIST — the repo has never deployed an edge function. The platform-native equivalent is a Vercel Node serverless function (the webhook route handler) doing the same work, OR offloading to a job (see §4). Edge functions would be a foreign pattern here; prefer a Node route handler / oRPC procedure for QR, and the webhook handler for the PDF+email side-effect chain.

## 4. BACKGROUND JOBS / ASYNC / WEBHOOKS — no runtime exists

**No queue/job-runner/cron-handler/webhook-ingestion code.** No `supabase/functions/`. No Inngest/Trigger.dev/pg-boss/BullMQ. `apps/web/vercel.json` is `{ "$schema": ..., "crons": [] }`.

**What IS wired (partial cron seam):**
- The manifest type declares `capabilities.server.cron: {slug, schedule}[]` and `capabilities.server.webhooks: string[]` (packages/db/src/schema/core.ts:561-565, re-exported through module-kit).
- `packages/modules/scripts/vercel-json-codegen.ts:33-44` walks `MODULE_REGISTRY`, collects `capabilities.server.cron`, and emits `vercel.json` cron entries with path `/api/cron/<slug>.<cronSlug>`. It references "the `apps/web/app/api/cron/[jobSlug]/route.ts` handler will consume" — **but that handler does not exist** (`apps/web/app/api/cron/` is absent). `pnpm modules:sync` writes vercel.json; `modules:check-vercel-json` is a CI drift gate.
- No module currently declares any cron or webhooks (grep of all manifests is empty), so vercel.json stays `[]`.

**Webhooks are type-only — NO codegen, NO handler.** Unlike cron, nothing materializes `capabilities.server.webhooks`. The architecture doc shows the planned `api/modules/[moduleSlug]/webhooks/[hookSlug]/route.ts` (architecture.mdx:399) and Appendix paths (monorepo.mdx:633 `/api/modules/<slug>/webhooks/<hook>`), but it is unimplemented.

**For reliable ticketing (Stripe webhook → mint → QR+PDF → email):** The minimal reliable pattern on this stack is: (1) dedicated raw-body webhook route handler verifies signature and persists the event + ticket intent SYNCHRONOUSLY (idempotent on Stripe event id), returns 200 fast; (2) the heavy QR/PDF/email work runs either inline (acceptable at low volume — pdf-lib + email is sub-second) or is deferred to a Vercel Cron sweep over "pending" tickets (using the already-wired cron codegen). There is no durable queue today; a Vercel Cron + a `status` column on the ticket table is the lowest-new-infra reliable approach. A `packages/jobs` or Inngest/Trigger.dev integration would be the heavier alternative.

## 5. ENV — `packages/env` conventions

`packages/env` is a `@t3-oss/env-core` + zod package with two entry points: `src/server.ts` (`serverEnv`, server-only) and `src/client.ts` (`clientEnv`, `NEXT_PUBLIC_` only, enforced at build). Adding Stripe/email keys = add zod fields to `serverEnv.server` (e.g. `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CONNECT_CLIENT_ID`, `RESEND_API_KEY`, `EMAIL_FROM`) and any public ones (`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`) to BOTH the `client` object and the explicit `runtimeEnv` map in client.ts. Optional-with-dev-stub keys follow the `VERCEL_TOKEN`/`DEV_STUB_VERCEL` precedent (`.optional()` + an enum-string stub flag transformed to boolean). turbo.json `globalPassThroughEnv` lists `NEXT_PUBLIC_*` (covers public keys) and explicit secrets like `SUPABASE_SECRET_KEY` — new secrets used in cached tasks should be added there too. architecture.mdx:1001 §15 has the canonical env table to extend.

## 6. STORAGE — mature, directly reusable

Two buckets, both created by hand-authored Drizzle SQL migrations (NOT supabase/config.toml — those bucket blocks are commented out):
- `tenant-assets` (public) — packages/db/drizzle/0002_tenant_assets_bucket.sql. `public=true`, public read policy, insert/delete gated by `tenant_members` membership on the path's tenant segment. Path scheme `tenants/<tenantId>/<assetId>.<ext>`.
- `tenant-audio` (private) — packages/db/drizzle/0006_tenant_audio_bucket.sql. `public=false`, NO select policy; reads go through short-TTL signed URLs from the service-role admin client.

Server helpers (packages/db/src/storage/server.ts): `getStorageAdmin()` singleton service-role client, `signAudioReadUrl(key, ttl)` (signed read with documented TTL tiers 24h public / 15min auth), `rewriteStorageOrigin` (dev-tunnel). Client-safe URL synth in url.ts. Upload is a three-step oRPC flow: `assets.signUpload` → client PUTs to Storage → `assets.register` (packages/orpc/src/routers/assets.ts). Local config: supabase/config.toml `[storage] file_size_limit = "50MiB"`, S3 protocol enabled. **For tickets/PDFs:** add a `tenant-tickets` PRIVATE bucket via the same migration recipe; serve PDFs via signed URLs exactly like audio.

## DOC/CODE DRIFT FOUND
- README.md:48 lists `packages/email` as existing; it does not.
- getting-started.mdx:131 `mkdir -p packages/{...,email}` and the package list imply email exists; it's a planned dir.
- monorepo.mdx:442 says shows "Depends on: ... `email`, `domains`" — shows does not import email (it doesn't exist).
- Architecture/monorepo describe `api/modules/[slug]/webhooks/[hook]/route.ts` and `api/cron/[job]/route.ts` as part of the layout; neither route handler exists in apps/web.
- Cron codegen (`vercel-json-codegen.ts`) references a consuming `api/cron/[jobSlug]/route.ts` that is not present — codegen is ahead of runtime.

## Reuse for Farrago
## NEW shared platform packages/capabilities to ADD

1. **`packages/payments` (NEW shared package)** — mirror `packages/domains`'s shape (SDK client + dev stub gated by an env flag like `DEV_STUB_STRIPE`). Exports: singleton Stripe client (copy the `getStorageAdmin()` lazy-singleton pattern from packages/db/src/storage/server.ts), `createCheckoutSession`, Connect helpers (`createConnectAccount`, `createAccountLink`, `getAccountStatus`), and `constructWebhookEvent(rawBody, sig)`. Consumed by BOTH the ticketing and membership modules → justifies extraction per monorepo.mdx:671. Add a core `tenant_stripe_accounts` table (tenant_id PK, stripe_account_id, charges_enabled, details_submitted) for per-tenant Connect.

2. **`packages/email` (NEW shared package — already designed in docs, just unbuilt)** — React Email layout + `sendEmail()` (Resend in prod, Mailpit/SMTP via :54324 in dev). Build exactly to the monorepo.mdx:477-498 spec. Modules supply their own templates under `packages/modules/src/<slug>/server/emails/` (ticket emails, receipts, membership welcome/renewal). This also unblocks the existing `members.invite` stub.

3. **A webhook route-handler contribution mechanism (NEW platform plumbing in apps/web — the one unavoidable apps/web edit).** The webhook capability is type-only with no runtime. Add the single generic handler `apps/web/app/api/modules/[moduleSlug]/webhooks/[hookSlug]/route.ts` (already in the architecture spec) that: reads raw body, looks up the target module's registered webhook handler from the registry, verifies signature via `packages/payments`, dispatches. This is generic infra — once it exists, modules contribute webhook handlers purely via the registry/manifest (`capabilities.server.webhooks`), satisfying the "no apps/web edits per module" goal. Extend `module-kit`/registry so a module can export a `webhookHandlers: Record<hookSlug, (event)=>Promise<void>>`, and add codegen for webhooks paralleling the existing `vercel-json-codegen.ts` cron codegen.

4. **Cron handler (NEW — completes a half-built seam).** The cron CODEGEN already exists (vercel-json-codegen.ts → vercel.json paths `/api/cron/<slug>.<job>`). Add the missing consumer `apps/web/app/api/cron/[jobSlug]/route.ts` that parses `<slug>.<job>`, authenticates the Vercel cron secret, and dispatches to the module's registered cron handler. Useful for reliable ticket-mint retries and membership renewal sweeps.

5. **A QR/PDF utility (module-local first, extract later).** Put QR + PDF generation INSIDE the ticketing module (`packages/modules/src/ticketing/server/`) using a QR lib + pdf-lib (Node runtime). Reuse storage wholesale: add a private `tenant-tickets` bucket via the same Drizzle SQL migration recipe as 0006_tenant_audio_bucket.sql, upload PDFs with `getStorageAdmin()`, serve via signed URLs like `signAudioReadUrl`. Extract to `packages/pdf` only if memberships also need it.

## REUSE AS-IS (no change)
- **Storage**: `getStorageAdmin()`, signed-URL pattern, bucket-via-migration recipe, three-step upload oRPC flow — directly reusable for ticket PDFs and member assets.
- **oRPC procedure ladder**: `publicTenantProcedure` (no auth, tenant from Host) is the anonymous-buyer entry point for ticket checkout; `moduleProcedure(slug)` for promoter dashboard CRUD; `publicProcedure` for the door scanner if needed. No new auth plumbing required for anonymous buyers.
- **env**: extend serverEnv/clientEnv zod schemas + turbo passThroughEnv for STRIPE_*/RESEND_*; follow the optional+dev-stub precedent.
- **Module registry + sync/codegen**: ticketing→events and membership→ticketing deps are NOT supported (see gaps) but the registry/router composition (packages/router, packages/modules/src/routers.ts) is the place that mechanism would extend.
- **shows schema** as the events baseline (add capacity, status, price tiers; keep `ticketUrl` as a fallback external link).

## Gaps for Farrago
- BLOCKING FOR BASIC TICKETING NOW (rank 1, most blocking): Stripe webhook ingestion runtime. The oRPC handler cannot take raw-body signed webhooks; the architecture-spec'd route handler apps/web/app/api/modules/[moduleSlug]/webhooks/[hookSlug]/route.ts does NOT exist. Without it there is no way to confirm payment → mint a ticket. This is the single hardest dependency and requires the one likely apps/web edit (a generic webhook route handler) plus a registry mechanism so modules register handlers without further apps/web edits.
- BLOCKING (rank 2): packages/payments / Stripe integration is 100% greenfield — no client, no Connect onboarding, no checkout session creation, no tenant_stripe_accounts table, no STRIPE_* env. Needed before any checkout works.
- BLOCKING (rank 3): packages/email does not exist — no application-level sendEmail(). Ticket-delivery emails and receipts cannot be sent (Mailpit only catches Supabase Auth mail). Designed in docs but unbuilt; also blocks the existing members.invite stub.
- BLOCKING (rank 4): QR + PDF generation — no libs, no code. Needed to produce scannable tickets. Lower than payments/webhook because the libraries are trivial to add and run inline in the webhook flow; reuses existing storage infra.
- PARTIALLY BLOCKING (rank 5): inter-module dependencies (ticketing→events). The platform has NO module-dependency model — Manifest/Capabilities has no `dependsOn`/`requires` field, and enable/disable does no dependency resolution. Ticketing referencing events tables/routers needs either a declared dep mechanism or a pragmatic direct import within packages/modules (acceptable since both ship in the same package). Door scanner + guestlist are oRPC/route work that the platform already supports.
- NON-BLOCKING FOR TICKETING / NEEDED FOR MEMBERSHIPS LATER (rank 6): recurring Stripe subscriptions + subscription lifecycle webhooks (invoice.paid, customer.subscription.deleted) — extends packages/payments after one-time checkout works.
- NON-BLOCKING / MEMBERSHIPS LATER (rank 7): member accounts / member login. Supabase Auth + the profiles/tenant_members model exists, but a tenant-scoped *member* (fan) identity distinct from artist/admin roles, plus a 'My Tickets' surface, is new modeling. Anonymous-buyer ticketing works via publicTenantProcedure without it.
- NON-BLOCKING / RELIABILITY UPGRADE (rank 8): durable background jobs/queue. There is no queue; cron codegen exists but its route handler doesn't. For launch, inline webhook processing + a Vercel-cron retry sweep over a ticket `status` column suffices; a real queue (Inngest/Trigger.dev/pg-boss) is a later hardening step.
- DOC DRIFT to fix: README/getting-started/monorepo claim packages/email exists and shows depends on it; architecture/monorepo describe webhook+cron route handlers that don't exist; cron codegen is ahead of its runtime consumer.

## Open questions
- Per-tenant Stripe Connect vs platform-as-merchant: which model does Farrago want? Connect fits the multi-tenant white-label posture and tenant isolation, but adds onboarding UX (account links) and changes fee/payout flows. This decision shapes the tenant_stripe_accounts schema and checkout session params.
- Inter-module dependency mechanism: does the team want a real declared `dependsOn` in the manifest with enable-time resolution (platform feature, more work), or is a pragmatic same-package direct import (ticketing imports events tables/router from packages/modules) acceptable for v1? The latter avoids platform changes but couples modules.
- Reliability of mint→QR→PDF→email: inline in the webhook (simplest, fine at low volume) vs deferred via the cron-sweep retry pattern vs adopting a durable job runner (Inngest/Trigger.dev)? Affects whether to build the missing cron route handler now.
- Member (fan) identity model: should members be Supabase Auth users with a new tenant-scoped membership table, or a lighter email-keyed record? Affects 'My Tickets' and free-QR-per-event for members.
- Is editing apps/web for the generic webhook + cron route handlers acceptable as one-time platform plumbing (after which modules contribute via registry), given the 'do not edit apps/web' constraint? This appears unavoidable since route handlers must physically exist in the app.
- Should QR/PDF and payments be extracted to shared packages immediately (two consumers exist: ticketing + membership) or kept module-local until proven? monorepo.mdx:671 prescribes 'extract on second consumer' — both modules are planned, arguing for immediate extraction of packages/payments and packages/email.

## Citations
- `package.json (+ all apps/*/package.json, packages/*/package.json) — repo-wide grep` — Zero payments/email/QR/PDF/job dependencies in any package.json (grep returned empty)
- `packages/ (ls: no email dir; auth,db,domains,env,module-kit,modules,orpc,router,tenant,ui only)` — packages/email does not exist on disk
- `apps/docs/content/docs/monorepo.mdx:480` — packages/email is planned, not implemented
- `apps/docs/content/docs/getting-started.mdx:254` — packages/email not yet implemented, planned update_15/16
- `README.md:48` — README lists packages/email as existing (drift)
- `packages/orpc/src/routers/members.ts:46` — members.invite throws notImplemented requiring @modules-fm/email
- `packages/db/src/schema/core.ts:561-565` — Manifest declares server.webhooks and server.cron capability fields
- `packages/db/src/schema/core.ts:85-118` — ModuleCapabilities.server type: orpc, webhooks[], cron[]
- `packages/modules/scripts/vercel-json-codegen.ts:25-44` — Cron codegen emits /api/cron/<slug>.<cronSlug> into vercel.json from manifests, referencing a not-yet-existing route handler
- `apps/web/vercel.json:3` — vercel.json crons is empty
- `packages/modules/src/*/manifest.ts` — No module declares webhooks or cron (manifest grep empty)
- `apps/docs/content/docs/architecture.mdx:399-400` — Planned webhook + cron route handlers in App Router layout, not implemented
- `apps/web/app/api/ (find route.ts)` — Only existing route.ts: orpc, debug-trace, auth/callback (no api/cron, no api/modules/.../webhooks)
- `packages/orpc/src/server/handler.ts:19-67` — oRPC handler uses @orpc/server/fetch RPCHandler — RPC protocol, unsuitable for raw-body Stripe webhooks
- `apps/web/app/api/orpc/[[...orpc]]/route.ts:18-22` — oRPC route binds appRouter for GET/POST/HEAD
- `supabase/ (ls: no functions dir)` — No supabase/functions dir (no edge functions ever deployed)
- `apps/docs/content/docs/monorepo.mdx:496-498` — Mailpit on :54324 catches only Supabase Auth mail; app email has no sender
- `apps/docs/content/docs/monorepo.mdx:646` — Module-specific email templates live in packages/modules/src/<slug>/server/emails/
- `apps/docs/content/docs/monorepo.mdx:671` — No @modules-fm/payments or @modules-fm/storage yet; extract on second consumer
- `packages/env/src/server.ts:13 + packages/env/src/client.ts:10-44` — env split: serverEnv (server-only) + clientEnv (NEXT_PUBLIC_ only, explicit runtimeEnv map)
- `packages/env/src/server.ts:30-37` — Optional secret + dev-stub-flag env precedent (VERCEL_TOKEN optional, DEV_STUB_VERCEL enum->bool)
- `turbo.json (globalPassThroughEnv)` — turbo globalPassThroughEnv lists NEXT_PUBLIC_* and SUPABASE_SECRET_KEY
- `apps/docs/content/docs/architecture.mdx:1003-1024` — Canonical prod env table to extend
- `packages/db/drizzle/0002_tenant_assets_bucket.sql:17-72` — Public bucket tenant-assets created via hand-authored Drizzle SQL migration with membership-gated RLS
- `packages/db/drizzle/0006_tenant_audio_bucket.sql:26-66` — Private bucket tenant-audio, public=false, no select policy, signed-URL reads
- `packages/db/src/storage/server.ts:35-130` — getStorageAdmin() singleton service-role client + signAudioReadUrl with TTL tiers
- `packages/orpc/src/routers/assets.ts:1-30, 200-300` — Three-step signed-upload oRPC flow (signUpload -> PUT -> register)
- `packages/db/src/schema/core.ts:441-451` — tenants table has no Stripe/Connect/billing fields
- `packages/orpc/src/procedures.ts:4-6, 51, 227 + architecture.mdx:809-814` — Procedure ladder includes publicProcedure (no auth) and publicTenantProcedure (no auth, tenant from Host) — needed for anonymous buyer flow
- `apps/docs/content/docs/modules.mdx:1031` — modules.mdx anticipates tickets module needing checkout/Stripe Connect/QR/webhook/email
- `apps/docs/content/docs/modules.mdx:11` — shows proves every seam except webhooks/cron
- `packages/modules/src/shows/schema.ts:43-68` — shows schema is the events baseline (m_shows_shows with ticketUrl external link)
- `supabase/config.toml ([storage], [edge_runtime])` — supabase config storage buckets are commented out; edge_runtime enabled but unused
