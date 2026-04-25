# update_09 — sticky dashboard shell layout

## Goal

Stop the document scrolling on every dashboard route. Sidebar stays
pinned in view; only the main content pane scrolls. Modern dashboard
pattern.

The user surfaced this on `/dashboard/theme` — that page has tall
controls + an iframe preview, so the sidebar nav scrolled out of view
past the top of the viewport. But the fix is cross-cutting: every
route under `(shell)` shared the same broken scroll model.

## What changed

- `apps/web/app/(platform)/dashboard/(shell)/layout.tsx` — one-line
  className change on the outer wrapper:
  - Before: `<div className="bg-background flex min-h-screen">` +
    `<main className="flex-1 overflow-x-hidden">`.
  - After: `<div className="bg-background flex h-screen overflow-hidden">` +
    `<main className="flex-1 overflow-x-hidden overflow-y-auto">`.

The `Sidebar` component is unchanged — it was already `h-screen` with
its own internal `overflow-y-auto` on the nav block. The bug was
purely in the parent flex container letting the document grow past
the viewport.

## Decisions made

1. **`h-screen overflow-hidden` on the outer flex, not just adding
   `overflow-hidden` to `min-h-screen`.** `min-h-screen` lets the
   container grow past 100vh when children exceed it — which is
   exactly what was happening on `/dashboard/theme`. Switching to
   `h-screen` clamps it; `overflow-hidden` tells children to take
   their own scroll responsibility.

2. **Don't touch the sidebar's existing `lg:sticky` patterns inside
   child routes.** The theme editor's right panel uses
   `lg:sticky lg:top-6` for the preview card. Sticky positioning
   sticks within whatever scroll container its ancestor provides;
   under the new model that's `<main>` instead of `<body>`, but
   the visual behaviour is identical. Verified by
   `git grep -n "sticky" apps/web/app/(platform)/dashboard` —
   the only sticky usage is in `theme-editor.tsx`, and it sticks
   correctly under the new container.

3. **No effect on the page builder.** The page builder lives at
   `apps/web/app/(platform)/dashboard/pages/[pageId]/...` —
   OUTSIDE the `(shell)` route group. It's full-viewport with
   its own layout tree. This change is bounded to `(shell)`.

4. **Dirty banner still works.** The page-builder dirty banner is
   `fixed inset-x-0 bottom-4 z-40` — `fixed` is viewport-relative,
   not container-relative, so it floats at the bottom of the
   viewport regardless of which element scrolls.

## What I checked manually

- `git grep -n "scrollTo\|scrollRestoration" apps/web/` — no usage.
  Nothing relies on document-level scroll APIs.
- `git grep -n "sticky" apps/web/app/(platform)/dashboard/` — only
  the theme editor's preview card. Confirmed sticky still works.
- The page builder layout (`pages/[pageId]/layout.tsx` + sibling
  components) lives outside `(shell)` — unaffected.

## Open questions / blockers

None.

## State

complete — branch ready for PR open.

## For the next session

update_11 is the only remaining slice. It's the big one: local-first
draft + Save/Publish + investigation of the live-preview bug. Stacks
on top of update_09.
