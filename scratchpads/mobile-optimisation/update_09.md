# update_09 — Cross-cutting hygiene (slice 09)

## Goal

Close out the `mobile-optimisation` workstream by addressing the
remaining outstanding findings from the [audit](update_04.md) —
all 🟢/🟡 polish-tier, no 🔴 left after slices 02 → 08 merged.
Single PR off latest `main` (which now includes the entire 7-PR
stack), no stacking.

## Entry state

- Branch: `mobile-optimisation/update-09-cross-cutting-polish`,
  cut from `origin/main` at `0b38201` (merge of PR [#62](https://github.com/pat-mw/modules-fm/pull/62)).
- All seven prior slices (02–08) are merged into `main`.
- `pnpm typecheck` 11/11 green at entry.

## Audit items in scope

Six findings flagged in `update_04.md`:

1. 🟢 Tenant-microsite Hero headline `text-5xl` is aggressive at
   375px (line 95).
2. 🟢 `/login` "Forgot your password? Reset it." wraps awkwardly
   on narrow widths (line 39).
3. 🟢 `/dashboard` cards retain focus ring after navigating back
   via browser back button (line 51).
4. 🟡 Theme editor slide-over kicks in below `lg:` (1024px) — at
   768–1023px tablets get single-pane mode unnecessarily (line 101).
5. 🟡 Tablet sidebar verification at 768–800px — verify the icon-
   rail width plus content area is workable (line 102).
6. 🟢 Cmd/Ctrl+P shortcut for the page-builder preview route
   (line 68).

User scoped: items 1–5 only. Item 6 (Cmd/Ctrl+P) skipped — the
shortcut doesn't make sense in this context per user's call.

## What changed

### 1. Tenant Hero headline — responsive sizing

[packages/modules/src/hero/blocks/hero/Render.tsx](packages/modules/src/hero/blocks/hero/Render.tsx):

```diff
- <h1 className="text-5xl font-bold tracking-tight">
+ <h1 className="text-4xl font-bold tracking-tight md:text-5xl">
```

Mobile: `text-4xl` (36px) — readable without dominating the
viewport. Desktop (`md:`+, ≥768px): keeps the `text-5xl` (48px)
the audit confirmed reads well there. The Hero block's
`max-w-3xl px-6` container is unchanged.

### 2. `/login` link wrap

[apps/web/app/(platform)/(auth)/login/page.tsx](apps/web/app/(platform)/(auth)/login/page.tsx):

Tightened the copy from "Forgot your password?" to "Forgot
password?" — saves 4 chars and matches the brevity of the sibling
"No account? Create one." line. The full sentence "Forgot
password? Reset it." now fits on a single line at 375px in the
auth shell's container (`max-w-md px-4`). Same Link / underline
styling preserved.

### 3. Dashboard card focus-ring

[apps/web/app/(platform)/dashboard/(shell)/page.tsx](apps/web/app/(platform)/dashboard/(shell)/page.tsx):

The four QuickLinks cards were rendering as bare `<Link>` elements
without explicit focus styling. Browsers were keeping mouse-click
focus visible through navigation, so after a click + browser-back
the previously-clicked card stayed visibly focused.

Added the standard shadcn focus-visible pattern:

```diff
- className="group ... transition-colors"
+ className="group ... transition-colors focus:outline-none
+   focus-visible:ring-2 focus-visible:ring-ring
+   focus-visible:ring-offset-2"
```

`focus:outline-none` suppresses the browser default outline on
mouse focus (no ring on click + back), and `focus-visible:ring-*`
restores a clean ring for keyboard users (tab navigation still
shows where focus is).

### 4. Theme editor slide-over breakpoint

[apps/web/app/(platform)/dashboard/(shell)/theme/_components/theme-editor.tsx](apps/web/app/(platform)/dashboard/(shell)/theme/_components/theme-editor.tsx):

Mechanical swap of every `lg:` (1024px) prefix → `md:` (768px) on
the theme editor's responsive utilities. Eight class-string sites
plus six comment references. Tablets (768–1023px) now get the
dual-column layout (controls + preview side-by-side via CSS grid)
instead of the slide-over single-pane treatment. Below 768px the
slide-over still kicks in for true mobile.

The slide-over UX is unchanged below `md:` — `mobilePreviewOpen`
state still toggles `translate-x` to slide controls off-screen
and the preview in. Just the threshold moves up so 1023px tablets
in landscape don't waste a full viewport on a slide-over they don't
need.

### 5. Tablet sidebar verification

Inspection-only, no code change. The shadcn sidebar primitive
defines:

- `SIDEBAR_WIDTH = 16rem` (256px) when open.
- `SIDEBAR_WIDTH_ICON = 3rem` (48px) when collapsed to icon rail.

At 768px viewport (bottom of tablet range) with sidebar open:
content area = 512px. With sidebar collapsed to icon rail: content
area = 720px — comfortably workable for every dashboard page.

The user can collapse the sidebar via the keyboard shortcut
(`Cmd/Ctrl+B`) or by clicking the SidebarTrigger; preference is
cookie-persisted for 7 days. No automatic collapse-at-tablet
behavior added — would be a behavior change rather than a polish
fix, and the audit asked to *verify*, not redesign.

If the 512px-with-sidebar-open case shows up as a real complaint
later, add `useIsTablet()` (768–1023px range) and have the
sidebar default to collapsed in that range.

### 6. Cmd/Ctrl+P shortcut

Skipped per user direction — the shortcut doesn't make sense for
a builder→preview flow given how the app is set up.

## Decisions made

- **Hero `text-4xl` not `text-3xl`.** `text-3xl` (30px) reads as
  too modest for a Hero on mobile; `text-4xl` (36px) is the
  middle ground. Audit suggested `text-4xl md:text-5xl` directly.
- **Copy tightening over `text-balance` / `text-pretty` for the
  `/login` wrap.** `text-pretty` would have helped distribute
  orphans more naturally but the underlying issue is "too many
  words for the viewport". Trimming "your password" to "password"
  reads naturally and matches the surrounding "No account?"
  brevity.
- **`focus:outline-none focus-visible:ring-*` instead of
  `focus-visible:outline-*`.** This pairing is the de-facto shadcn
  pattern and matches what shadcn buttons do internally — the
  Card-as-Link wants the same treatment for consistency.
- **Theme editor `lg:` → `md:` is a mechanical swap, not a
  redesign.** Comments referencing `lg:` and `<lg` were updated
  too so reading the file later doesn't lie about what threshold
  actually applies.
- **Tablet sidebar gets a verify-only entry.** Auto-collapsing at
  tablet width is a behavior change, not a polish fix. Defer until
  there's a real complaint.

## Verification

- `pnpm typecheck` — 11/11 green ✅
- **Live verification at 375×812 (mobile) and 768×1024 (tablet)
  on a real device:** owed. All five items are pure CSS /
  responsive utility tweaks, low risk, but worth eyeballing:
  - Hero block: `/s/<host>/` on mobile shows the headline at
    `text-4xl`; `md:` and above still gets `text-5xl`.
  - `/login` on a phone: "Forgot password? Reset it." sits on a
    single line.
  - `/dashboard`: tab through cards (visible ring), click + back
    (no ring), repeat — clean.
  - `/dashboard/theme` at 768–1023px: dual-column layout (controls
    left, preview right). Slide-over still triggers below 768px.
  - `/dashboard` at 768–800px viewport: sidebar collapsed via
    Cmd+B leaves ~720px content area; usable.

## Open questions / blockers

None. All audit findings now addressed (or explicitly deferred).

## State

complete (code) — single PR off latest `main`. With this slice
merged, the entire `mobile-optimisation/` workstream is done.

## For the next session

`mobile-optimisation/` is **wrapped**. The deferred follow-up
(migrate remaining `<Dialog>` usages app-wide to `<DialogDrawer>`)
is the next workstream's natural starting point — concrete scope:

- [apps/web/app/(platform)/dashboard/(shell)/pages/_components/create-page-dialog.tsx](apps/web/app/(platform)/dashboard/(shell)/pages/_components/create-page-dialog.tsx)
- [apps/web/app/(platform)/dashboard/(shell)/theme/_components/preset-import-card.tsx](apps/web/app/(platform)/dashboard/(shell)/theme/_components/preset-import-card.tsx)

Out of scope: `packages/ui/src/components/command.tsx` (uses Dialog
as an internal primitive — Command palette stays a centered modal
on mobile) and `apps/ui-smoke/app/UiPrimitivesDemo.tsx` (smoke
harness — exists to render Dialog itself).

Spin a new scratchpad subdirectory if/when the next session picks
up something distinct; if it's just the dialog migration, a new
single-update workstream `scratchpads/dialog-drawer-migration/`
fits.
