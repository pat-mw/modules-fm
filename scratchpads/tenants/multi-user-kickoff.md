# Multi-user-per-tenant — workstream kickoff

> Status: queued, not yet scoped. This doc is a one-pager so the
> dependency is named and won't get rediscovered later. Trigger to
> formally scope is when collaboration features (named feedback,
> per-user comment threads, presence on shared playback) move up
> the roadmap.

## Why

The platform today maps **one Supabase auth user → one tenant**.
The user's primary tenant is resolved via `tenants.listMine()`
(see `apps/web/app/(platform)/dashboard/_components/orpc-provider.tsx:43`)
and there's no concept of "user X has access to tenant Y" beyond
ownership.

This is a deliberate MVP shortcut, not a permanent design choice.
It blocks several real product surfaces:

- **Named collaborator feedback** on draft tracks (slice I+ of the
  `stream/` workstream). Anonymous share links work without
  multi-user, but "Sarah said this kick is too loud at 0:42"
  requires an identifiable Sarah.
- **Multi-artist labels / managers** managing artist tenants — one
  manager shouldn't need separate logins for each artist they
  represent.
- **Studio + remote engineer workflows** where two people work on
  the same catalog asynchronously.

The **`stream/`** workstream is the most concrete forcing function.
Spec doc `scratchpads/stream/update_16_streaming-spec.md` §5.4
documents how that workstream gates `private` track audio reads
behind `tenantProcedure` — today resolves to "owner only", post-
multi-user resolves to "any tenant member" with no storage
re-architecture. The auth predicate is the only thing that swaps.

## What lands

| Surface | Change |
|---|---|
| `tenant_members` table | New: `(userId, tenantId, role, addedAt)`, unique `(userId, tenantId)`. Roles: `'owner' \| 'admin' \| 'member'` initially. |
| `tenants.ownerId` migration | Either keep `ownerId` for the bootstrapping owner (one row in `tenant_members` always carries `role: 'owner'`), or replace with a derived view. Leaning keep — backfill is one query. |
| `tenants.listMine()` | Returns the union: tenants where the user is a member of any role. |
| `tenant-switcher` UI | Dashboard-level switcher (top nav) to flip between tenants the user belongs to. Today is single-tenant; switcher is hidden when membership count is 1. |
| Invite flow | Owner generates an invite token (`tenant_invites` table: `token, tenantId, role, email?, expiresAt, redeemedBy`). Email is optional — pasteable link works too. Sign-up flow + login flow both intercept `?invite=<token>` and accept it on confirm. |
| Auth predicate in oRPC | `tenantProcedure` checks membership via `tenant_members`, not ownership. Cache the membership lookup per request. |
| RLS upgrades | Storage policies (`tenant-assets`, `tenant-audio`) currently key off the path's `tenantId`. They continue to work as-is — RLS doesn't care which user inside a tenant is requesting; it just cares the tenant scope is right. The auth predicate does the user→tenant check at the procedure layer. |
| Welcome/onboarding flow | Today (`/welcome`) creates a tenant for new signups. Post-multi-user, redirect signup-with-invite to the invitee tenant instead of forcing tenant creation. |

## What stays the same

- Single-tenant scoping at the data layer. Every module-owned table
  keeps `tenantId`; nothing gains `userId`.
- RLS policies on Storage buckets. They're already path-keyed by
  tenant.
- The signed-URL flow for stream audio. The TTL tier is decided by
  the procedure tier, not by the specific user.

## What blocks this from starting today

Nothing technical — it's a sequencing choice.

The blockers are all product:

- **Roles model**: `owner / admin / member` is a sketch. Real
  decisions: can a `member` upload? edit settings? invite others?
  delete tracks? Probably needs a per-tenant role config that
  modules opt into ("the `stream` module says: members can upload
  audio but not delete albums").
- **Quota / tier implications**: do invites count against a tenant
  seat limit? Pricing implication.
- **Identity**: today auth is Supabase email/password + magic links.
  Adding GitHub / Google / etc. is parallel work that pairs
  naturally with multi-user.
- **Audit trail**: who changed what, when? Not present today.
  Becomes meaningful with multiple actors per tenant.

## Carry-forwards from `stream/update_16_streaming-spec.md`

The streaming spec assumes this workstream **doesn't** ship before
slice I, and is built accordingly:

- `m_stream_*` tables have **no `ownerId`** — only `tenantId`. No
  backfill needed when membership lands.
- `m_stream_share_links` has no `createdBy` FK today; gets one
  when multi-user lands.
- Collab features (named feedback, comment threads on drafts) are
  explicitly out of slice I; deferred to a follow-up workstream
  that depends on this one.

## When to scope this

Trigger conditions (any one):

- A user explicitly asks for label/manager-style multi-tenant
  access.
- The `stream/` collab workstream (slice J — comments + named
  feedback) starts.
- A user explicitly asks for two engineers to work on one artist
  tenant.

Until then: queued.

## State

draft, not yet implementing.

## For the next session that picks this up

1. Read this file + `scratchpads/stream/update_16_streaming-spec.md`
   §5.4.
2. Read `apps/web/app/(platform)/dashboard/_components/orpc-provider.tsx`
   to understand current single-tenant resolution.
3. Read `packages/orpc/src/routers/tenants.ts` to see the existing
   `listMine`.
4. Decide the roles model with the user — that's the gating
   product question.
5. Then a slice plan analogous to `stream/update_01.md`.
