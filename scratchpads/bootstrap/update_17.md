# update_17 — `/dashboard/domains` UI (Vercel Platforms blocks)

## Goal

Land the custom-domain management surface that `packages/domains`
was pre-shaped for in update_14. Install the `<CustomDomain />` and
`<DNSTable />` blocks from the Vercel Platforms registry, adapt them
for our workspace layout, add the missing `domains.getStatus` oRPC
procedure they poll, wire server actions + page, and verify the full
add → verify → remove flow end-to-end against the dev stub.

## Branch

- Off `main`; the bootstrap chain is merged down.
- Independent PR (not stacked on #13, since reset-password touches
  different files).

## What actually landed

### Vercel Platforms block install — by hand, not CLI

- The `npx @vercel/platforms@latest add ...` path is a thin wrapper
  around `shadcn@latest add <registry-url>`. Our
  `packages/ui/components.json` uses a Tailwind v4 (CSS-first)
  shape with `tailwind.config = ""`; modern shadcn CLI rejects that
  as "Invalid configuration". Workaround: fetch the registry JSON
  directly from `https://registry.platforms.guide/{custom-domain,dns-table}.json`,
  extract the file content, adapt imports inline.
- This matches update_07's shadcn-install pattern (install to
  `packages/ui`) for the `table` primitive, and update_14's
  "blocks live in apps/web" note for the registry blocks themselves
  (they import app-specific server actions — lifting them to
  `packages/ui` would force a DI shape that Vercel's registry doesn't
  use).

### Missing shadcn primitive — `table`

- `packages/ui/src/components/table.tsx` — fetched from
  `https://ui.shadcn.com/r/styles/new-york/table.json`, `@/lib/utils`
  rewritten to `@modules-fm/ui/lib/utils` per existing primitive
  pattern. No CLI involvement (same components.json mismatch).

### New deps in `apps/web`

- `lucide-react` — icons used by both blocks.
- `swr` — the block polls `getDomainStatus` every 20s via `useSWR`.
- `@modules-fm/domains` (workspace:\*) — the server actions + page
  import types from the root barrel (`BlockStatusResponse`) and
  transitively from `view.ts`. `@modules-fm/domains` was already in
  `next.config.ts`'s `transpilePackages`.

### `packages/domains/src/view.ts`

- `BlockStatus` extended with `'Domain is not added'`. Upstream Vercel
  Platforms block branches on this state when the user has typed a
  domain but hasn't Saved yet. The oRPC `getStatus` procedure returns
  this when no non-removed row exists for the requested domain.

### `packages/orpc/src/routers/domains.ts` — new `getStatus` procedure

- `tenantProcedure.input({ domain }).handler(...)` composes
  `toBlockStatus(row, info)` from `view.ts`. On missing/removed row,
  returns `{ status: 'Domain is not added', dnsRecordsToSet: [] }`.
- On existing non-removed row, hits `createDomainsClient().getDomainInfo(domain)`
  to refresh DNS records each call (the block polls every 20s so
  the user sees the latest provider state without a separate verify).

### `apps/web/app/(platform)/dashboard/domains/`

- `page.tsx` — RSC. Resolves the user's first tenant via
  `tenants.listMine`, scopes subsequent calls via an `x-tenant-id`
  header, renders the `<CustomDomain />` block + a server-rendered
  `<DomainsList />`. Filters out `removed` rows per update_14's
  status-mapping table. Shows a "seed a tenant" nudge when the user
  has no tenants (handles the empty-dashboard edge case).
- `_actions.ts` — `'use server'` actions called by the client blocks:
  `addDomain(domain)`, `getDomainStatus(domain)`, `verifyDomainById(id)`,
  `removeDomainById(id)`. Each re-resolves the user's primary tenant
  via `tenants.listMine` and composes a scoped `Headers` for the
  `createServerCaller` — single-tenant for now; tenant-switcher UI
  lands later.
- `_components/dns-table.tsx` — `<DNSTable />` + `<DNSCopyButton />`.
  Adapted from Vercel Platforms; imports rewritten. Uses our
  workspace `Table` primitive + `Button` + `cn` + `lucide-react`.
- `_components/custom-domain.tsx` — `<CustomDomain />` +
  `<DomainConfiguration />` + `<DomainStatusIcon />` + `<InlineSnippet>`.
  Adapted from Vercel Platforms with two notable differences:
  1. `dnsRecordsToSet` treated as an array end-to-end (our
     `BlockStatusResponse` shape). Upstream's registry code used
     `records={[data.dnsRecordsToSet]}` which assumes a single
     record; stub and real clients both return arrays, so pass
     through.
  2. A new "Verify now" button inside `DomainConfiguration` when a
     `domainId` prop is provided. Dev flow (stub) needs a way to
     flip `pending → active` without waiting for the production
     cron reconciler. Calls `verifyDomainById` + revalidates SWR.
- `_components/domains-list.tsx` — new client-side list of existing
  rows with Remove and embedded `<DomainConfiguration />` per row.
  Local `useState` for optimistic removal (filters the removed row
  out of the client-rendered list immediately).

## Verification

End-to-end flow, signed in as `pat@modules.fm`, `DEV_STUB_VERCEL=true`:

| Step | Result |
|------|--------|
| `pnpm typecheck` | 11/11 pass |
| `GET /dashboard/domains` (first load) | 200, shows "No custom domains yet" |
| Fill `artist1.test`, click Save | row inserted with `status='pending'`, `is_apex=true`; DNSTable renders `A @ 76.76.21.21 Auto` below the card |
| Reload | list shows `artist1.test · PENDING · APEX` with Remove + inline DNSTable + Verify/Refresh buttons |
| Click "Verify now" | `domains.verify` runs → DB flips `pending → active`; block's SWR revalidates → "Domain is configured correctly." |
| Click "Remove" | `domains.remove` soft-flips `active → removed`; optimistic-UI hides the card |
| Reload | list empty (the filter in page.tsx hides `removed`) |
| Fill `band.example.com`, click Save | row inserted with `is_apex=false`; DNSTable renders `CNAME @ cname.vercel-dns.com Auto` |
| `preview_logs(level=error)` | one `ECONNRESET` from a reload-during-flight fetch (harmless); no app errors |

Database state at the end (after cleanup `DELETE FROM custom_domains WHERE domain IN (...)`): 0 rows.

## Decisions made

- **Block source fetched from the registry by hand.** The shadcn CLI
  path through `@vercel/platforms` choked on our Tailwind v4 / empty
  `tailwind.config` shape. Rather than rework `components.json` to
  appease the CLI, pull the block source directly. Downside: we own
  the adapt layer. Upside: we control the import paths, can fix the
  `dnsRecordsToSet`-as-single-record footgun in upstream's code, and
  don't have to re-run the CLI when upstream bumps.
- **Blocks live in `apps/web`, not `packages/ui`.** Update_14's plan
  said `packages/ui/src/components/blocks/`, but the Vercel-shaped
  blocks import app-level server actions (`../actions/add-custom-domain`)
  by design. Lifting them to `packages/ui` would mean either DI-ing
  the actions through props (divergent from upstream) or having
  `packages/ui` import from `@modules-fm/web` (wrong layering).
  Keep them in `apps/web` next to the server actions they consume.
  If a second app later needs the same surface, lift then.
- **Single-tenant simplification in server actions.** The actions
  re-resolve the user's primary tenant per invocation via
  `tenants.listMine`. There's no tenant-switcher UI yet; the user has
  exactly one tenant (the demo). Once tenant switching lands, the
  helper `buildTenantHeaders()` becomes a one-line swap to read from
  a cookie or URL param — same function signature.
- **`getDomainStatus` hits the provider every call.** 20s SWR + a
  real `client.getDomainInfo()` per call is fine for MVP dev; with
  the stub it's instant. In prod, a layer of Redis or SWR-server
  caching can sit in front if Vercel's rate limit bites, but that's
  a future concern.
- **`'Domain is not added'` lives in `view.ts`, not in the block.**
  The Vercel Platforms block branches on the string state; the
  semantics of "no row, no status" is a domain-package concern.
  Keeping the enum canonical in `view.ts` means if a future
  procedure surface needs to express the same state, there's one
  source of truth.
- **`removeDomain` is soft-remove** per update_14's design. The page
  filters `removed` rows out of the list so the UX matches the
  `Valid/Pending/Invalid/Not added` block's expected inputs.
- **"Verify now" button is a dev-flow affordance, not prod UX.**
  Production domains go through the cron-driven reconciler; the
  block's Refresh button is the production-intended polling surface.
  But without a cron in dev, "Verify now" is how an artist gets
  past Pending → Active against the stub. Gating on an explicit
  `domainId` prop keeps it opt-in.
- **`CustomDomain` component preserves `defaultDomain` / `defaultDomainId`
  props** in its API even though our list doesn't render a default-domain
  single-instance. They're upstream's shape; keeping them in the
  signature makes any future "default domain highlight" cheap.

## Open questions / blockers

- **`addDomain` doesn't return the row id.** After Save, the block
  can't show a Verify-now button because it doesn't know the id.
  Workaround: user reloads, the list renders the row with its id,
  clicking Verify there works. Nicer fix: extend the oRPC `add`
  procedure's return to include id (it already inserts the row and
  returns it; the action just needs to surface it). Low priority —
  two-step works.
- **Optimistic-UI for Remove only filters client-side `rowState`.**
  If the user reloads fast, the DB soft-flip is authoritative and
  the page renders correctly. If the mutation fails, the client
  state briefly diverges. Real error handling (rollback the filter
  on error) is a follow-up.
- **`domains.add` swallows `DomainsConfigError` through the generic
  `Error` instanceof branch.** Real prod would surface this as a
  prominent "contact the platform operator" state; for now the
  operator gets a plain 500 and the dev sees it in logs. Fine for
  DEV_STUB_VERCEL=true where the config error path never fires.
- **Rate limit on `domains.add` (architecture §13) — still deferred.**
  Not visible in single-user dev.
- **RLS on `custom_domains` — still deferred.** All reads go through
  tenant-scoped oRPC procedures today.
- **No multi-tenant tenant switcher.** Server actions pick the first
  tenant; fine for MVP.

## State

complete — 11/11 typecheck, add/verify/remove verified end-to-end
against the dev stub with a real signed-in user, DB state confirmed at
each step, no app errors. One carried-forward open question (`/dashboard/domains`
UI) retires.
