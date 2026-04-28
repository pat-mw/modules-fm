# update_01 — Dialog → DialogDrawer migration

## Goal

Migrate the remaining `<Dialog>` usages in `apps/web` to the
responsive `<DialogDrawer>` primitive shipped in slice 08
(`mobile-optimisation/update_08.md`). On phones these dialogs were
rendering as small centered modals with a lot of dimmed canvas
around them — desktop convention applied to a mobile viewport.
DialogDrawer renders a centered Dialog on desktop (≥768px) and a
bottom-anchored Vaul Drawer on mobile.

## Entry state

- Branch: `dialog-drawer-migration/update-01`, cut from
  `mobile-optimisation/update-09-cross-cutting-polish` (PR [#64](https://github.com/pat-mw/modules-fm/pull/64)).
  Stacked PR.
- `pnpm typecheck` 11/11 green at entry.
- `<DialogDrawer>` primitive already shipped in slice 08; the
  page-builder migrations (PageSettingsDialog, ConflictPrompt) are
  already on it.
- This scratchpad's a one-off — not expected to grow into a
  multi-update workstream.

## Migration scope

Two app-side dialogs:

- [apps/web/app/(platform)/dashboard/(shell)/pages/_components/create-page-dialog.tsx](apps/web/app/(platform)/dashboard/(shell)/pages/_components/create-page-dialog.tsx)
  — "+ New page" dialog from `/dashboard/pages`.
- [apps/web/app/(platform)/dashboard/(shell)/theme/_components/preset-import-card.tsx](apps/web/app/(platform)/dashboard/(shell)/theme/_components/preset-import-card.tsx)
  — theme preset paste importer from `/dashboard/theme`.

Out of scope (intentionally):

- [packages/ui/src/components/command.tsx](packages/ui/src/components/command.tsx)
  — uses `<Dialog>` as an internal primitive for the Command palette.
  Centered modal makes sense on mobile too; replacing would mean
  rewriting Command.
- [apps/ui-smoke/app/UiPrimitivesDemo.tsx](apps/ui-smoke/app/UiPrimitivesDemo.tsx)
  — smoke harness; the demo's job is to render `<Dialog>` itself.

## What changed

### 1. `<DialogDrawerTrigger>` — new primitive export

[packages/ui/src/components/dialog-drawer.tsx](packages/ui/src/components/dialog-drawer.tsx):

The slice 08 primitive shipped without a Trigger because the two
page-builder dialogs (PageSettingsDialog, ConflictPrompt) had
opted for controlled state — the dialog was opened from external
buttons, not via a built-in trigger. The two dialogs migrated this
slice (`CreatePageDialog`, `PresetImportCard`) each use the
trigger pattern: a single button that opens the dialog. Refactoring
both to controlled state would have meant deleting working code
and adding open-state setters for no real reason.

Cleaner: extend the primitive with `<DialogDrawerTrigger>` that
branches the same way the others do.

```tsx
function DialogDrawerTrigger(props) {
  const { isMobile } = useDialogDrawerContext()
  if (isMobile) return <DrawerTrigger {...props} />
  return <DialogTrigger {...props} />
}
```

Vaul's `DrawerTrigger` and Radix's `DialogTrigger` share the same
prop shape (both accept `asChild`, both forward refs to the
trigger element), so the branch is structural — no contract change
for callers. Both Trigger primitives know to consume their own
parent's open state via context, so wiring is automatic.

Exported from `dialog-drawer.tsx` alongside the existing components.

### 2. CreatePageDialog migrated

[apps/web/app/(platform)/dashboard/(shell)/pages/_components/create-page-dialog.tsx](apps/web/app/(platform)/dashboard/(shell)/pages/_components/create-page-dialog.tsx):

Mechanical swap per the slice 08 porting recipe:

- Import path: `@modules-fm/ui/components/dialog` →
  `@modules-fm/ui/components/dialog-drawer`.
- Component renames: `Dialog → DialogDrawer`,
  `DialogContent → DialogDrawerContent`,
  `DialogHeader → DialogDrawerHeader`,
  `DialogTitle → DialogDrawerTitle`,
  `DialogDescription → DialogDrawerDescription`,
  `DialogFooter → DialogDrawerFooter`,
  `DialogTrigger → DialogDrawerTrigger`.
- `open` / `onOpenChange` props unchanged.
- Form body and validation logic unchanged.

No behavioural changes on desktop — `DialogDrawerContent` falls
through to `<DialogContent>` at ≥768px with the same default styling.

### 3. PresetImportCard migrated

[apps/web/app/(platform)/dashboard/(shell)/theme/_components/preset-import-card.tsx](apps/web/app/(platform)/dashboard/(shell)/theme/_components/preset-import-card.tsx):

Same swap, plus one nuance: the existing `<DialogContent>` had
`max-h-[85vh] max-w-2xl overflow-y-auto` to constrain a paste
textarea + diff preview that can grow tall. On mobile,
`<DialogDrawerContent>` already provides keyboard-aware height
constraint via `max-h-[92dvh]` + an inner `overflow-y-auto` body —
applying `vh`-based caps on mobile would re-introduce the slice 08
bug where the cap doesn't shrink when the keyboard opens. Solution:
gate the desktop overrides behind `md:`:

```diff
- <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
+ <DialogDrawerContent className="md:max-h-[85vh] md:max-w-2xl md:overflow-y-auto">
```

On mobile (no `md:`), the wrapper's defaults take over. On desktop,
the same long-paste behaviour as before. Updated the file's leading
docblock to describe both code paths.

### 4. Docs updated

[apps/docs/content/docs/ui-components.mdx](apps/docs/content/docs/ui-components.mdx):

- Added `DialogDrawerTrigger` to the example import list and JSX
  example.
- New paragraph under the example clarifying that the Trigger is
  optional and the controlled pattern (no Trigger, external button
  with `onClick`) is the alternative — preferred when more than
  one element opens the same dialog.

## Decisions made

- **Add `DialogDrawerTrigger` to the primitive instead of
  refactoring the two callers to controlled state.** Both dialogs
  have a single trigger each; the trigger pattern is idiomatic
  shadcn and is the simpler shape. Slice 08's
  `PageSettingsDialog` had two triggers (kebab item + gear button)
  and rightly went controlled — that's still the right call there
  and was preserved.
- **`md:`-prefix `max-h-[85vh] max-w-2xl overflow-y-auto` on
  `PresetImportCard` rather than push them into the
  `DialogDrawerContent` desktop branch.** Pushing them into the
  primitive's desktop branch would change the visual behaviour for
  every existing consumer (PageSettingsDialog, ConflictPrompt,
  CreatePageDialog) — they don't have tall content, but adding a
  `max-h: 85vh` baseline could subtly affect centering or shadow.
  Scoping the override to one caller keeps the blast radius small.
- **Don't touch `<CommandDialog>` (`packages/ui/src/components/command.tsx`).**
  The command palette is a desktop-first surface and a centered
  modal is the right shape on every viewport size. Vaul's
  bottom-drawer geometry would lose the keyboard-driven
  command-palette UX it's optimised for. Out of scope.

## Verification

- `pnpm typecheck` — 11/11 green ✅
- **Live verification on real devices owed** (mobile + desktop):
  - `/dashboard/pages` → click "+ New page" → on mobile, bottom
    drawer slides up with the form; on desktop, centered dialog
    opens. Title + slug inputs work; collision warnings render;
    submit creates and redirects.
  - `/dashboard/theme` → "Import preset" → on mobile, bottom drawer
    with the textarea + diff preview; on desktop, max-w-2xl
    centered dialog with `max-h-[85vh] overflow-y-auto`. Paste a
    tweakcn preset → diff renders → Apply works.
  - Both paths: focusing inputs on mobile triggers Vaul's keyboard
    handling (Android height-restore patched in slice 08 fix-up
    `e01fabe`). No drawer-stuck-at-partial-height regression.

## Open questions / blockers

None.

## State

complete (code) — single-PR workstream. Stacked off PR [#64](https://github.com/pat-mw/modules-fm/pull/64).

## For the next session

This workstream's a one-off; no slice 02 expected. The
`DialogDrawer` primitive is now feature-complete for the app's
current needs (Trigger added, both app-side dialogs migrated,
docs updated to match).

If more dialogs land in the future, the porting recipe is
unchanged from slice 08:

1. Swap the import: `@modules-fm/ui/components/dialog` →
   `@modules-fm/ui/components/dialog-drawer`.
2. Rename each component prefix: `Dialog… → DialogDrawer…`
   (including `DialogTrigger → DialogDrawerTrigger` if the dialog
   uses one).
3. Keep `open` / `onOpenChange` as-is.
4. Keep the body content as-is.
5. If the existing `<DialogContent>` had `max-h-*` / `max-w-*` /
   `overflow-y-auto` overrides, gate them behind `md:` so they
   don't fight the mobile drawer's built-in keyboard-aware sizing.

The natural next workstream is whatever new feature you're picking
up — there's no carry-forward from this one.
