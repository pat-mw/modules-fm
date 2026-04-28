# update_04 — Commit 3: shared infra (Markdown + formatShowDate)

## Goal

Land two reusable UI primitives in `@modules-fm/ui` that the shows
module will consume in commit 6 — and that future modules with
rich-text content or scheduled events will reuse without
re-implementing.

## What changed

- **`packages/ui/package.json`** — added three deps:
  - `react-markdown@^9` (RSC-compatible)
  - `remark-gfm@^4` (GitHub-flavoured markdown extensions)
  - `rehype-sanitize@^6` (default schema, defence-in-depth on raw HTML)
- **`packages/ui/src/components/markdown.tsx`** (new) — single
  `<Markdown>{string}</Markdown>` component. Server-renderable. Uses
  Tailwind's `prose` typography rules. Accepts an optional
  `className` for size variants.
- **`packages/ui/src/lib/format.ts`** (new) — three helpers:
  - `formatShowDate(date, { timezone, locale })` — full `Tue, 28 April
    2026 at 22:35 BST` format. Used by `ShowPage.tsx` (detail page)
    and Manager's row labels.
  - `formatShowDateShort(date, { timezone, locale })` — compact
    `28 Apr · 22:35 BST` for list rows.
  - `formatShowDateOnly(date, { timezone, locale })` — date-only
    `28 April 2026`.
  All three swallow invalid `Date` inputs (return `''`) so callers
  don't have to pre-validate when reading from JSON / form state.

## Decisions made (as executed)

1. **Built on `Intl.DateTimeFormat`, not `date-fns-tz`.** `date-fns`
   is already a `packages/ui` dep but `date-fns-tz` would be a fresh
   addition. `Intl` is in every modern runtime, has solid IANA-zone
   support since Node 18, and is what the platform should standardise
   on for module-facing format helpers. `date-fns` stays available
   for richer relative-time / parsing needs the helpers don't cover.
2. **Locale defaults to `en-GB`**. Matches the existing platform
   convention (day-month-year ordering, 24-hour clock). Per-tenant
   locale override is a v2 concern; the shows settings schema can
   add a `locale` field later without breaking the helpers.
3. **`prose prose-sm` styling on Markdown by default**. Caller
   appends `className` for size / colour variants. The shows
   description renders comfortably in `prose-sm` for the show
   detail page; bumping to `prose-base` is a one-prop change.
4. **`rehype-sanitize` with the default schema, not a custom
   allowlist.** The default schema is a known-safe HTML subset
   matched to GFM output. Loosening it is a deliberate decision
   per future module need.
5. **No `Markdown` consumer yet in this commit.** Verifying the
   primitive works end-to-end happens in commit 6 when shows ships
   the Render path. Splitting it out keeps the diff focused and
   avoids back-and-forth verification when shows lands.

## Verification (in-session)

- `pnpm typecheck` — 12/12 green.
- Deps installed cleanly via `pnpm install` (4 added — `react-markdown`,
  `remark-gfm`, `rehype-sanitize`, plus a transitive).

## Open questions / blockers

None.

## State

complete — ready to commit and proceed to commit 4 (asset pipeline).

## For the next session

Commit 4 is the largest infrastructure piece in this PR. It lands the
real Supabase Storage integration:
1. Hand-authored Drizzle migration creating the `tenant-assets`
   bucket + RLS policies on `storage.objects`.
2. New `packages/db/src/storage.ts` exposing the admin Supabase
   client + `getAssetPublicUrl(storageKey)` + `loadAsset(tenantId, id)`.
3. Real implementations replacing the `notImplemented` stubs in
   `packages/orpc/src/routers/assets.ts` for `signUpload`, `register`,
   `delete`.
4. Two new UI primitives:
   - `packages/ui/src/components/blocks/asset-picker.tsx` —
     `<AssetPicker assetId? onChange/>` with upload + browse tabs.
   - `packages/ui/src/components/blocks/asset-image.tsx` —
     server component, `<AssetImage assetId? alt width height/>`
     with `next/image`.
5. `apps/web/next.config.ts` `images.remotePatterns` for the local
   Supabase host (`127.0.0.1:54321`) so `next/image` accepts the
   bucket URLs.

Test the upload path manually before relying on Manager: drop a
temporary `<AssetPicker>` somewhere reachable (or use shows' Manager
once commit 6 lands).
