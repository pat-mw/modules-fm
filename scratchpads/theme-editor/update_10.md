# update_10 — paste preset moves into a Dialog

## Goal

Replace the inline-expand UI in `<PresetImportCard>` with a shadcn
`Dialog`. The trigger button stays in the editor's top stack; click
opens a modal containing the existing textarea + diff preview +
warnings + Apply / Clear / Close. UX nit, no behaviour change to
parser / merge-or-replace logic.

## What changed

- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/preset-import-card.tsx`:
  - Imports `Dialog`, `DialogContent`, `DialogDescription`,
    `DialogFooter`, `DialogHeader`, `DialogTitle`, `DialogTrigger`
    from `@modules-fm/ui/components/dialog` (already exported via
    the existing shadcn primitive).
  - Restructured the component so a single render returns a
    `<Dialog>` wrapping both the trigger Card and the
    `<DialogContent>`. Removed the previous early-return
    branching.
  - Trigger uses `<DialogTrigger asChild>` so the existing
    "Paste preset" `Button` styling is preserved.
  - `DialogContent` is `max-w-2xl max-h-[85vh] overflow-y-auto`,
    so long pastes / large diff lists scroll inside the modal
    rather than overflowing the viewport.
  - Textarea grows to `min-h-[12rem]` (was a fixed `h-40` ≈ 10rem)
    + receives `autoFocus` since the dialog opens with the
    obvious next action being "paste". Combined with
    `overflow-y-auto` on the dialog body this still scrolls
    cleanly with very long pastes.
  - Apply auto-closes the dialog (existing `setOpen(false)` flows
    through `handleOpenChange(false)` which also clears `raw`).
  - Close button still present in the footer; Escape and overlay
    click close via shadcn `Dialog` defaults. Focus trap is
    automatic.

## Decisions made

1. **Single `<Dialog>` wrapping both Card + DialogContent.** The
   alternative — Card on its own and Dialog as a sibling, both
   controlled by the same `open` state — works but separates the
   trigger from the content visually in the JSX. Wrapping keeps
   the relationship obvious to future readers.

2. **`max-h-[85vh]` not `[80vh]`.** The plan said `[80vh]`; bumped
   to 85 because the warning banner + diff blocks together can be
   tall (light + dark each have their own block, plus the
   warnings list, plus the textarea), and 80vh forced too much
   internal scroll on standard laptop viewports. 85vh leaves
   ~15vh for the page chrome behind it which is enough to feel
   modal-y.

3. **`autoFocus` on the textarea.** The user opens this dialog
   to paste — focusing the textarea on open is the obvious move.
   shadcn `Dialog` doesn't enforce autofocus on a specific child;
   the prop on the `Textarea` does it.

4. **Don't clear `raw` on Apply alone — clear it on close.**
   Apply happens to call `handleOpenChange(false)` which clears.
   This way the artist can also just close-without-applying and
   come back to a clean dialog later. Same end-state.

## Open questions / blockers

None.

## State

complete — branch ready for PR open.

## For the next session

update_09 next (sticky dashboard shell). Branches off `main` (or
`update-07-docs-closeout` until that merges) since it doesn't touch
theme files. Then update_11 (the big slice) stacks on update_10.
