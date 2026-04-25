# update_05 — tenant-scoped preflight + Vercel-side resilience

## Goal

PR #29 fixed the soft-removed-row resurrect path, but the prod
repro (`moodflow.ai` re-add still throwing
`DomainsAlreadyRegisteredError`) showed the rule was too narrow:
the user removed the domain via the **Vercel dashboard manually**,
not via our Remove button, so our DB row was still in `pending`
status — not `removed`. The previous preflight only resurrected
`status='removed'` rows, so the user got blocked.

## What changed

### `packages/domains/src/operations.ts::addDomain` — tenant-scoped preflight

The unique index on `custom_domains.domain` is global (tenant-
agnostic), so we still query by domain alone. New decision tree:

| Existing row             | Behaviour       |
|--------------------------|-----------------|
| none                     | fresh insert    |
| same tenant, any status  | resurrect/refresh — reuse row id, flip to `pending` |
| different tenant, `removed` | take over — re-assign tenantId + resurrect |
| different tenant, non-removed | conflict — `DomainsAlreadyRegisteredError` |

`client.addDomain` on a domain already attached to the same Vercel
project is idempotent (Vercel returns the existing entry), so the
same-tenant refresh case is safe to call.

### `packages/domains/src/operations.ts::tryAddSibling` — same logic for `www.<apex>`

Mirrors the apex preflight. Difference: when the same-tenant www
sibling already exists in a healthy state, we silently skip rather
than refresh (the user added the apex; they didn't ask us to touch
a healthy www). Cross-tenant non-removed www becomes a non-fatal
sibling failure with a clear message rather than a hard throw — the
apex add still lands.

### `packages/domains/src/client/real.ts::removeDomain` — swallow Vercel 404

If Vercel doesn't have the domain anymore (typically because the
user removed it manually via the Vercel dashboard), the `removeDomain`
call now treats the 404 as a no-op and lets the DB-side soft-delete
proceed. The two systems converge to "removed" rather than getting
stuck with one side claiming "exists" and the other "absent".

### `tooling/scripts/smoke-domains.ts` — three new scenarios, one revised

- Revised `conflict` scenario → `same-tenant refresh: re-adding a
  non-removed row in the same tenant resurrects (no conflict)`.
  Asserts row id reused, status stays pending.
- New `cross-tenant conflict: a non-removed row in a different
  tenant blocks the add` — pre-seeds a row owned by a different
  tenant, asserts the second-tenant add throws with `already
  registered`.
- New `cross-tenant takeover: a removed row in a different tenant
  is taken over by the new caller` — pre-seeds a soft-removed row
  on tenant A, asserts adding from tenant B reuses the row id and
  re-assigns `tenantId`.

12/12 scenarios passed.

## Verification

- [x] `pnpm typecheck` (domains, orpc, web)
- [x] Smoke 12/12 against local Supabase + dev stub
- [x] Preview verified end-to-end:
  - Pre-seeded a `preview-stale.test` row (status=pending) →
    re-added via the form → both rows landed (apex + auto-paired
    www), inline paired card rendered with both DNS records.
  - Pre-seeded `preview-conflict.test` on a DIFFERENT tenant →
    re-added from demo tenant → form shows clean amber error
    "Domain already registered: preview-conflict.test", no opaque
    Server Components error, no session loss.

## Decisions made

- **Same-tenant any-status → refresh.** A tenant that owns a
  domain should always be able to re-add it without ceremony,
  regardless of why the DB row is in its current state (stale
  Vercel sync, mid-pending poll, manual Vercel-side removal).
  Vercel's `addProjectDomain` is idempotent on same-project re-
  adds, so there's no risk of duplicating the Vercel-side record.
- **Cross-tenant + removed → take over.** A soft-removed row on
  tenant A doesn't reserve the domain for them forever — first
  tenant to re-add gets it. Avoids the "soft-removed rows act as
  permanent squat" failure mode.
- **Vercel 404 on remove is non-fatal.** Manual cleanup in the
  Vercel dashboard is a normal operator workflow; our Remove
  button shouldn't punish the user for it.
- **Cross-tenant non-removed sibling is a non-fatal warning, not
  a thrown error.** The user added an apex; if `www.<apex>`
  happens to be claimed by another tenant (rare but possible),
  the apex still lands and the form shows a clear inline message.
  Throwing here would block the entire add for an edge case the
  user didn't directly cause.

## Open questions / blockers

- Out of scope: the original `client.addDomain` failure surface
  when Vercel returns a 409 because the domain is registered to a
  different Vercel **project** (not the same project). Currently
  bubbles raw. Worth a follow-up to map to a `DomainsRegisteredElsewhere`
  error class so the form can show "Domain is registered to a
  different Vercel project — contact support" rather than the SDK's
  default JSON.

## State

complete — 4 fixes landed, smoke 12/12 green, preview verified
both same-tenant refresh and cross-tenant conflict paths.

## For the next session

If the user reports more "Domain already registered" surprises,
the most likely cause now is the cross-tenant case (genuinely
registered elsewhere). Triage by querying:
```sql
SELECT id, tenant_id, status, created_at FROM custom_domains WHERE domain = '<input>';
```
If the row exists under a different tenant_id with non-removed
status, the conflict is correct — escalate to admin reassignment
rather than code change.
