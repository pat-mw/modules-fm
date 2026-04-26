# update_20 — keyboard preview in font picker

## Goal

When the artist arrow-keys through the cmdk font combobox, the
highlighted family applies LIVE to both dashboard preview surfaces
(Components panel + Live site) WITHOUT committing to
`themeDraftCollection`. Selecting (Enter / click) commits as today;
closing the popover, pressing Escape, or clicking outside reverts.

Composes naturally on top of update_19 — the keyboard preview
adds a per-row scoped `<link>` tag that lives only while the
popover is open, separate from the saved-theme `<link>` mounted
by `<ThemeEditor>` in update_19.

## What changed

Single file: `apps/web/app/(platform)/dashboard/(shell)/theme/_components/font-picker-card.tsx`.

- **Imports**: added `useEffect` (was removed in update_19, now
  needed for the preview effect) and re-added `googleFontsHref`.
- **Module scope**:
  - `ALL_BY_FAMILY: Map<string, FontCategory>` — O(1) lookup for
    resolving the highlighted family's category. Built once at
    load from `ALL_GOOGLE_FONTS`.
  - `PREVIEW_SCOPE_SELECTOR = '[data-theme-preview]'` — the DOM
    contract shared with `apps/web/lib/theme-preview.ts`.
  - `KEYBOARD_PREVIEW_LINK_ID_PREFIX = '__modules-fm-theme-fonts-keyboard-preview-'`
    — id prefix per-row so two rows can't clobber each other's
    `<link>` tags (defensive, since cmdk only allows one open
    Popover at a time).
- **`<FontRow>` per-row state**:
  - `previewFamily: string | null` — the currently highlighted
    family in the cmdk list.
  - `useEffect([previewFamily, name])` — applies the inline
    override + injects the Google Fonts `<link>`. Cleanup
    removes both. Skips `null` and the synthetic `__custom__`
    value. Resolves family→category via `findCuratedByFamily`
    first (so curated families use their hand-tuned `stack`),
    then `ALL_BY_FAMILY`. Falls back to `buildFontStack` for
    non-curated.
  - Inline override path: `style.setProperty('--' + name, stack)`
    on every `[data-theme-preview]` wrapper. Wins over the
    panel's `<style>` block thanks to inline-style specificity.
- **Wiring**:
  - `<Command value={previewFamily ?? primary ?? ''}
       onValueChange={(v) => setPreviewFamily(v || null)}>`
    — cmdk fires `onValueChange` every time the highlighted item
    changes (keyboard arrow, mouse hover, search-induced
    re-highlight). The `value` prop is REQUIRED: cmdk's source
    only invokes `onValueChange` when the component is
    controlled (looking at the runtime: `if (props.value !==
    undefined) { onValueChange(...); return; }`). Seeding from
    `primary` (the saved family) keeps that family highlighted
    on open instead of forcing an auto-highlight to "Inter" and
    a corresponding preview-flicker.
  - `<Popover onOpenChange={handleOpenChange}>` — closing routes
    through a wrapper that also clears `previewFamily`.
  - `handlePickCurated`, `handlePickGoogle`, `handleCustom` —
    each clears `previewFamily` BEFORE writing to the draft so
    the inline override doesn't mask the new cascade value.

## Decisions made

- **Preview kicks in on every highlight change.** cmdk auto-
  highlights the saved family on open (because `value` is
  seeded from `primary`), so the preview matches the saved
  state initially — no flicker. Once the artist arrow-keys to
  another family, that family previews. Confirmed with the
  user as the preferred behaviour — keeps the rule simple
  ("highlighted = previewed") and a fast Escape reverts.
- **Per-row scoped `<link>` tag** rather than adding to the
  shared saved-theme link from update_19. Keeps the keyboard
  preview's lifecycle (mount on highlight, remove on commit /
  close) cleanly separate from the saved-theme fonts already
  loaded by `<ThemeEditor>`. Avoids dep-array complexity in
  the saved-theme hook.
- **Curated families use the curated `stack`**, not
  `buildFontStack` — preserves the hand-tuned fallback chains
  from `packages/tenant/src/fonts.ts`. Falls through to
  `buildFontStack` for the ~1900 non-curated families.
- **Clear before commit** — the `setPreviewFamily(null)` call
  precedes `setVar` in every commit path so React unmounts the
  inline override before the theme draft updates. If you swap
  the order, the new draft writes its stack to the `<style>`
  block, but the inline override (still on the wrapper) wins
  with the OLD stack until the effect cleanup runs on the next
  render. Visible flash. Order matters.

## Open questions / blockers

None.

## Tied-off behaviour

- Two rows can't be open simultaneously (cmdk only supports one
  open Popover at a time), but the per-row `--${name}` scoping
  means even if a future change allowed it, two rows would only
  override their own var.
- The `__custom__` synthetic row is ignored by the effect.
- A previewed family that gets selected: order of operations
  guarantees no inline-style residue masks the saved cascade.

## State

complete — committed as `theme-editor: update_20 — keyboard preview in font picker`.

## For the next session

This was the last slice planned for this PR. update_21 is the
"render font name in its own font in the picker" feature, which
the user explicitly deferred for separate planning. The
recommended path (option A — track a session-scoped Set of
families that have been highlighted at least once, condition the
in-list `style.fontFamily` on membership) composes cleanly on top
of update_20: the keyboard preview's effect is a natural place
to add families to the Set.
