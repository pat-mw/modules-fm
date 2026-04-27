# update_05 — Auth + marketing top-align fixes (slice 05)

## Goal

The mobile audit (`update_04.md`, finding `🟡` for auth/marketing
pages) flagged that vertically-centred forms leave ~30vh of empty
space above the heading on tall mobile screens (812px). The user's
post-audit ground rule: ship easy wins first, and these surfaces
were the easiest top-align candidate.

Switch the auth route group + marketing landing from rigid
`items-center` / `justify-center` to **`safe center`** alignment:
content is centred when it fits in the viewport, but falls back to
top-align when it would overflow above the start. That gives the
"centred desktop look" for free at every breakpoint where the form
fits, and avoids hiding the heading on viewports that are too short
for centering to be safe.

This slice stacks on PR #58 (`mobile-optimisation/update-04-mobile-audit`)
and merges independently per the carry-forward stacking rule.

## Entry state

- Branch: `mobile-optimisation/update-05-auth-marketing-mobile`,
  cut from `mobile-optimisation/update-04-mobile-audit` at HEAD
  `610221e` (slice 04 — audit + decisions).
- `pnpm typecheck` 11/11 green at entry.
- The auth routes (`/login`, `/signup`, `/welcome`,
  `/reset-password`, `/reset-password/confirm`) all live under
  `apps/web/app/(platform)/(auth)/layout.tsx` — single touchpoint
  for the centring container.
- The marketing landing at `/` lives in
  `apps/web/app/(platform)/page.tsx` — its centring is on the
  `<main>` element directly.

## What changed

### `apps/web/app/(platform)/(auth)/layout.tsx`

- Line 15: `items-center` → `items-center-safe`. The auth wrapper is
  `flex` (row direction); `align-items: safe center` centres the
  form vertically when it fits and falls back to `flex-start`
  (top-align) when content height > container height.

### `apps/web/app/(platform)/page.tsx`

- Line 20: `justify-center` → `justify-center-safe`. The marketing
  `<main>` is `flex flex-col`; `justify-content: safe center` is the
  vertical-axis version (main-axis on a column flex container) of
  the same `safe` modifier.

No other files touched. Both surfaces keep `min-h-screen`, `py-16`
(safe top breathing room when content top-aligns), and horizontal
centring (`justify-center` / `items-center` on the cross-axis).

## How `safe center` behaves

The CSS `safe` keyword tells the browser: try the alignment, but if
applying it would cause overflow at the start (above the viewport),
fall back to `start` instead. That means:

- Tall viewport / short form (e.g. iPhone 14 portrait, 390×844
  visiting `/login`) → form vertically centred. Looks balanced.
- Short viewport / tall form (e.g. mobile landscape 375×500 visiting
  `/signup`'s 4-input form) → form top-aligns. Heading visible,
  user can scroll to remaining inputs.
- Desktop (1440×900) → form centred (content always fits).

This matches the user's instinct after seeing the first iteration:
"surely they should be centre aligned unless content is too tall?"

## Decisions made

- **Use `safe center`, not a `md:` responsive split.** The first
  pass landed `items-start md:items-center` / `justify-start
  md:justify-center`, which top-aligns on every mobile viewport
  regardless of whether centring would actually cause overflow.
  That over-corrected: short auth forms (`/login`,
  `/reset-password`) leave a similar amount of empty space below
  the form to what they used to have above. `safe center` does the
  right thing per-viewport without a breakpoint guess.
- **Tailwind v4 utility names are `items-center-safe` /
  `justify-center-safe` (modifier after the alignment value).** The
  intuitive `items-safe-center` / `justify-safe-center` form does
  not compile (computes to `justify-content: normal`). Confirmed by
  grepping the bundled `tailwindcss/dist/lib.js` — the canonical
  names in v4.2.4 are `<axis>-<value>-safe`.
- **Restart `pnpm dev` after class-name swaps that include new
  utility classes.** Turbopack HMR served stale class strings on
  every reload after the first edit; only a full `preview_stop` +
  `preview_start` picked up `items-center-safe` / `justify-center-safe`.
  This is the second time HMR caching has bitten this workstream
  (slice 02 saw the same with the shell migration); worth carrying
  forward as a ground rule.
- **Did not touch `apps/web/app/(platform)/auth/reset-password/confirm/page.tsx`**
  (the transient client-side hash callback). It uses the same
  centring pattern but is visible for <100ms in the happy path; the
  user scoped this slice to the listed surfaces.
- **Did not switch `min-h-screen` to `min-h-svh`.** Out of scope per
  the user's "narrowly scoped" instruction. Worth revisiting in a
  future polish slice (mobile address-bar sizing).

## Verification

- `pnpm typecheck` — 11/11 green.
- `apps/web/app/(platform)/(auth)/layout.tsx` and `page.tsx` are
  the only files modified.
- Live preview at `localhost:3000` (Turbopack, restarted to
  bypass HMR cache):
  - 375×812 mobile / `/` — `modules.fm` heading + buttons centred.
  - 375×812 mobile / `/login` — "Sign in" form centred.
  - 375×812 mobile / `/signup` — full 4-input form centred.
  - 375×812 mobile / `/reset-password` — form centred.
  - 375×500 short mobile / `/signup` — form top-aligns (safe
    fallback triggered; verified `getComputedStyle` returns
    `align-items: safe center` and `innerTop: 64` with content
    height > available area).
  - 1440×900 desktop / `/` and `/login` — centred (unchanged).
- `/welcome` and `/reset-password/confirm` not exercised live (gated
  behind a session-without-tenant and an email-link session
  respectively); coverage is implicit via the shared
  `(auth)/layout.tsx` edit. The single CSS selector also proves
  reach for both.

## Open questions / blockers

None.

## State

complete — both edits land, typecheck green, mobile + desktop
verified. Ready to commit + push as a stacked PR off
`mobile-optimisation/update-04-mobile-audit`.

## For the next session

Read `update_01.md` (workstream kickoff), `update_04.md` (audit +
decisions), this file (`update_05.md`).

Slice 06 is **dashboard content overflow fixes** — `/dashboard/pages`
becomes a card list on mobile, `/dashboard/domains` stacks the
Vercel Platforms `<CustomDomain />` + `<DNSTable />` blocks
vertically. Critical: per the user's post-audit decision (§ User
decisions in `update_04.md`), do NOT add `overflow-x-auto` as a
safety net on the inset wrapper. Fix wide children at the source.

Cut a new branch off this one:
`mobile-optimisation/update-06-dashboard-overflow-fixes`. Open as
a stacked PR off the slice 05 PR.

Branch lineage: `mobile-optimisation/update-02-shadcn-sidebar` (PR
#56) → `update-03-theme-mobile-preview` (PR #57) →
`update-04-mobile-audit` (PR #58) → `update-05-auth-marketing-mobile`
(this slice) → `update-06-dashboard-overflow-fixes` (next).

### Tip carried forward (HMR + Tailwind class swaps)

When swapping in a Tailwind utility that wasn't present anywhere
in the codebase before (here: `items-center-safe`,
`justify-center-safe`), Turbopack's HMR has missed the new class
twice in this workstream. If the computed style doesn't match the
class string, restart `pnpm dev` (or `preview_stop` +
`preview_start`) before debugging further. `getComputedStyle(el)`
returning the wrong value while the class string is correct is the
fingerprint.
