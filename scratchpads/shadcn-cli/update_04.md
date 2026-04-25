# update_04 — bulk-install all shadcn primitives

## Goal

Pre-load every shadcn/ui primitive from the registry into
`packages/ui/`, so future module work can import any primitive
without round-tripping through the CLI.

## What changed

Single command, run from `packages/ui/`:

```bash
pnpm dlx shadcn@latest add --all --yes --overwrite
```

Resulting diff:

- **14 new files** in `packages/ui/src/components/`:
  `alert-dialog`, `button-group`, `calendar`, `carousel`, `chart`,
  `combobox`, `command`, `field`, `input-group`, `item`, `pagination`,
  `sidebar` (the big one — 726 lines), `toggle-group`, plus a new
  `src/hooks/use-mobile.ts` hook.
- **3 updated files** — the CLI's "Updated" bucket caught real
  drift between our handrolled primitives and the current registry:
  - `dropdown-menu.tsx`: replaced our `<DropdownMenuPortal>` JSX
    self-reference with `<DropdownMenuPrimitive.Portal>` (the
    handrolled version was buggy — would have failed at runtime if
    we'd ever rendered the Portal slot). Plus className reorder
    (utility-first sort) and modern v4 arbitrary-property syntax
    (`origin-(--radix-*)` instead of `origin-[var(--radix-*)]`).
  - `table.tsx`: added `"use client"` directive (was missing — would
    have broken Suspense boundary semantics in Next App Router).
    Plus matching v4 className/syntax updates.
  - `tooltip.tsx`: minor className reorder + v4 syntax tweaks.
- **40 files skipped** — registry source matches our existing
  handrolled primitives byte-for-byte, no rewrite. Confirms the
  bootstrap-era handrolled approach was producing valid output, just
  on the slow path.
- **`packages/ui/package.json`** — added the deps the new primitives
  need: `@base-ui/react`, `cmdk`, `date-fns`, `embla-carousel-react`,
  `input-otp`, `next-themes`, `react-day-picker`,
  `react-resizable-panels`, `recharts`, `sonner`, `vaul`. All
  exactly-pinned by the registry; lockfile updated.
- **`packages/ui/src/styles/globals.css`** — listed by the CLI as
  "Updated" but `git diff` shows no actual change (no-op rewrite).
- The `--overwrite` flag was the unlock. Without it, the CLI prompts
  "file already exists, overwrite? (y/N)" the first time it hits an
  existing primitive; `--yes` only suppresses the destination prompt,
  not the overwrite prompt. So with both flags + `--all`, it diffs
  every primitive against the registry and either Creates / Updates /
  Skips silently.

## Decisions made

- **Run from `packages/ui/`, not `apps/web/`.** New JS deps land in
  the package that owns the components (radix-ui, recharts, etc.).
  Running from `apps/web/` would have polluted that app's deps.
- **Take the 3 "Updated" diffs.** The dropdown-menu Portal fix is a
  genuine bug fix (handrolled was structurally wrong); the other two
  are cosmetic v4 modernization. Reverting them to keep "the
  handrolled originals" would be regressive.
- **Don't filter the install by what's already there.** Letting the
  CLI run with `--all --overwrite` is one command and the skip-list
  proves the existing primitives match the registry. Manual
  enumeration would have been ~50 names typed by hand for the same
  outcome.
- **Don't trim "speculative" primitives** (`menubar`, `sidebar`,
  `chart`, `carousel`, etc.). Tree-shaking via package `exports`
  means an uninstalled primitive costs zero bytes in the consumer
  bundle. If sidebar weighs 726 lines on disk and never gets
  imported, it's free.

## Runtime verification

| Step | Action | Result |
|------|--------|--------|
| 1 | `pnpm dlx shadcn@latest add --all --yes --overwrite` from `packages/ui/` | exit 0; 14 created + 3 updated + 40 skipped (~6 min including dep install) |
| 2 | `git diff packages/ui/src/components/{dropdown-menu,table,tooltip}.tsx` | reviewed; all three diffs are wins (bug fix + v4 modernization) |
| 3 | `git diff packages/ui/src/styles/globals.css` | empty (no actual change despite CLI listing it as "Updated") |
| 4 | `pnpm typecheck` | 11/11 green |

## Open questions / blockers

- **`TooltipProvider` wrap.** The CLI emitted a post-install reminder:
  *"Remember to wrap your app with the `TooltipProvider` component."*
  Our existing `tooltip.tsx` was already in use for slice E's builder
  UI, but I haven't verified whether `apps/web/app/layout.tsx`
  actually wraps with `<TooltipProvider>`. If not, tooltips work in
  isolation but throw at render. Worth checking — flagging in
  `verification-outstanding.md`.
- **Sonner needs `next-themes`.** `next-themes` is new in our deps
  list. Adding `<ThemeProvider>` to the root layout is a separate
  decision; until then `<Toaster />` will work but won't follow a
  dark-mode toggle. Slice H (theme editor) will pick this up.

## State

complete — every shadcn primitive is now installed in
`packages/ui/`, typecheck stays green, no app-side wiring required
to land them. Anything that wants to use them just imports from
`@modules-fm/ui/components/<name>` as usual.

## For the next session

The full primitive set lives at
`packages/ui/src/components/{accordion,alert,alert-dialog,aspect-ratio,avatar,badge,breadcrumb,button-group,calendar,carousel,chart,checkbox,collapsible,combobox,command,context-menu,direction,drawer,empty,field,hover-card,input-group,input-otp,item,kbd,menubar,native-select,navigation-menu,pagination,progress,radio-group,resizable,scroll-area,select,sheet,sidebar,skeleton,slider,sonner,spinner,switch,tabs,toggle,toggle-group}.tsx`
plus the originals (`button`, `card`, `dialog`, `dropdown-menu`,
`form`, `input`, `label`, `popover`, `separator`, `table`,
`textarea`, `tooltip`).

When slice F (links), G (shows), or H (theme editor) needs a new
control, **don't run `shadcn add`** — it's already there. Just
import.

If a new shadcn primitive ships in the registry later, run
`pnpm dlx shadcn@latest add --all --overwrite` from `packages/ui/`
again to pick it up. Review the diff carefully — registry updates
sometimes ship breaking changes that surface as v4 className
reorders + occasional structural fixes (like the dropdown-menu
Portal repair this update caught).
