# update_04 — prod-testing bugs + UX polish

## Goal

Four fixes triggered by prod testing on PR #28:

1. Adding a previously-removed domain (e.g. `moodflow.ai` removed
   from Vercel manually) crashed with the opaque
   "An error occurred in the Server Components render" — the
   `DomainsAlreadyRegisteredError` was bubbling past the server-
   action boundary without Next 15 surfacing the message.
2. Soft-removed rows were blocking re-add even though the Vercel
   side was empty. An artist who clicked Remove and then changed
   their mind had no way to re-add their own domain.
3. The inline post-save DNS config after form submit only showed
   the apex A record — the auto-paired `www.<apex>` sibling lived
   in the DB but the inline view only queried the apex. Users saw
   two different record sets depending on whether they reloaded
   the page.
4. Rows in the `Your domains` list had no loading state — the DNS
   table (or "configured correctly" message) popped in after the
   first SWR poll completed with no interim feedback.

## What changed

### `packages/domains/src/client/operations.ts` — resurrect soft-removed rows

Preflight check now distinguishes non-removed rows (real conflict)
from soft-removed rows (resurrect). On resurrect, the existing row
id is reused (preserves history) and `status` flips back to
`pending` with fresh `vercelConfig` and `lastCheckedAt: null`.

Same logic applied to the auto-paired `www.<apex>` sibling in
`tryAddSibling` — if the www row was previously soft-removed, it
resurrects alongside the apex.

### `apps/web/.../_actions.ts::addDomain` — discriminated return

Server action now wraps the `caller.domains.add` call in try/catch
and returns `{ ok: true, sibling } | { ok: false, error: string }`.
Next 15's production error redaction (which strips `err.message`
and leaves only a digest) no longer hides the real cause — the
client sees `result.error` directly and renders it in the error
banner.

### `apps/web/.../_components/custom-domain.tsx` — inline paired render + error + skeleton

- Reads the new discriminated result from `addDomain(...)`:
  `result.ok === false` → set error banner, return; else process
  `result.sibling`.
- When `result.sibling?.ok === true`, stash `www.<apex>` in state
  and render `<PairedDomainConfiguration apex={domain} www={pairedWww} />`
  inline so the artist immediately sees BOTH DNS records. Matches
  the list-view behaviour — no reload needed for parity.
- Added `<DomainConfigurationSkeleton />`: spinner line + two
  pulsing placeholder rows. Rendered by `<DomainConfiguration />`
  and `<PairedDomainConfiguration />` while SWR is loading, so the
  card footer is never empty while data is in flight.

### `tooling/scripts/smoke-domains.ts` — two new scenarios

- `resurrect: re-adding a soft-removed apex resurrects the row` —
  asserts row id reused, status flips back to pending, sibling
  also resurrects. SQL soft-remove used to bypass Next's
  `revalidateTag` requirement when invoked from node.
- `conflict: re-adding a non-removed row throws DomainsAlreadyRegisteredError`
  — asserts the error fires with the right message.

10/10 scenarios green.

### `scratchpads/domain-dns-records/session-drop-bug.md` — new

Documents the auth-session-drop pattern observed on server-action
POST during preview verification. Includes manual-repro steps for
the user to confirm whether this happens outside MCP. If it only
fires in MCP it's a harness quirk; if it reproduces in regular
Chrome it's a separate bug to chase.

## Decisions made

- **Resurrect, not re-insert.** Update the existing row in place
  rather than deleting + inserting. Keeps the row id stable (which
  becomes meaningful once anything references it — audit logs,
  analytics, webhooks); also avoids a PK-change that would break
  any in-flight server-action that still holds the old id.
- **Server action returns discriminated union, doesn't throw.**
  Next 15 server actions in production redact `err.message` and
  surface only a digest. Returning `{ ok, error }` bypasses the
  redaction entirely — the error message is part of the action's
  normal return value and traverses the RSC wire uncensored.
  Preserves the `redirect('/login')` path through `callerForTenant`
  for genuine auth failures (that sentinel is caught by Next's
  framework boundary, not our try/catch).
- **Skeleton is inline, not a shared shadcn primitive.** Keeps the
  touch small, consistent with the "single `<DNSTable />`, no new
  UI components" ground rule in the plan. Can be extracted to
  `packages/ui` if another surface needs an identical shape, but
  three animate-pulse lines aren't worth the import graph yet.
- **Smoke script uses SQL soft-remove instead of `operations.removeDomain`.**
  `removeDomain` calls `invalidateTenantByHost(domain)` which
  requires Next's app-router runtime for `revalidateTag`. Node
  smoke scripts can't provide that context. Direct SQL update
  gets the same end-state — smoke is testing the resurrect path,
  not the Next cache-invalidation path.

## Verification

- [x] `pnpm typecheck` 11/11 green after each fix.
- [x] `pnpm modules:check-mount-paths` green.
- [x] `pnpm modules:check-vercel-json` green.
- [x] Smoke 10/10 (all existing + 2 new).
- [x] Preview: loading skeleton fires on page reload before
      `getDomainStatus` returns; observed on
      `dup-error.com` and `superb.fm` pending cards in the list.
- [x] Preview: `dup-error.com` (non-removed, pre-seeded) renders
      the pending state correctly — paired card title, DNS table
      with A @ 216.150.1.1, subtitle.
- [ ] Form submit → error banner surfaces clean error message.
      Blocked by session-drop in MCP preview
      (see `session-drop-bug.md`); smoke covers the underlying
      `operations.addDomain` throw path.
- [ ] Form submit → paired inline render. Same blocker;
      smoke + preview-with-fixtures covers the render layer.
- [ ] Re-add a previously-removed domain via the form.
      Same blocker; smoke covers `operations.addDomain` resurrect.

## Open questions / blockers

- Session drop on server-action POST — user is going to try
  manually on localhost and prod. If it only fires in MCP, it's
  not a bug. If it fires elsewhere, we ship this PR anyway
  (pre-existing, unrelated to this seam) and open a separate
  issue for auth cookie refresh.

## State

complete — four fixes landed, smoke green, typecheck green.
Pushing to PR; reviewer clicks required for the three items that
need a form-submit in a real browser.

## For the next session

If the session-drop bug holds manually, file a new scratchpad
(`scratchpads/auth-session-refresh/`) and chase the Supabase SSR
middleware refresh path. Start by comparing `packages/auth/src/server/client.ts`
with the current `@supabase/ssr` "Next App Router" cookbook — the
`setAll` implementation is where refresh tokens get written and is
the most likely suspect.
