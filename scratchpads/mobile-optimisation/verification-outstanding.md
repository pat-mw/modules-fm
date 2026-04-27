# Verification outstanding — `mobile-optimisation` workstream

What still needs to be run on a real device / local browser before
merging each open PR in this workstream. The in-session checks
(typecheck, narrow code review) are already done; everything below
needs a human at a screen — ideally a phone for the mobile flows.

**Shared pre-flight** for every section below:

```bash
# from repo root
supabase status || supabase start
pnpm install --frozen-lockfile
pnpm typecheck                               # expect 11/11 green
pnpm dev                                     # http://localhost:3000
```

Test creds: `pat@modules.fm` / `Hello_123` (from repo-root
`.env.local`). Test page builder pageId:
`00000000-0000-0000-0000-0000000000b1` (Demo Artist tenant home).

---

## PR #62 — slice 08 fix-up: graceful block edits + drawer keyboard + tooltip provider

**Why this is owed.** The fix-up commit landed without live mobile
verification — the dev environment (cloud Supabase + Turbopack HMR)
was too flaky during the session to walk the three flows in a real
browser preview. Code paths are narrow and typecheck is green, but
the drawer-keyboard fix in particular needs a *physical* mobile
keyboard to verify (desktop browsers don't raise an OS keyboard, so
the visualViewport never shrinks). The other two fixes can be
verified on desktop too.

### Issue 1 — Hero block: empty headline no longer crashes

Mobile (375×812) and desktop:

- [ ] Open `/dashboard/pages/00000000-0000-0000-0000-0000000000b1`.
- [ ] Tap a Hero block to select it; tap the inline **Edit** button
      (mobile only) or — on desktop — confirm the inspector pane is
      already showing the Hero editor.
- [ ] Clear the **Headline** field. **Expected:** no crash; canvas
      preview shows an empty `<h1>` (or whatever the Hero `Render`
      degrades to with `headline: ''`); the `Subtitle` and
      `Alignment` fields remain editable.
- [ ] Type a non-empty headline (e.g. `X`). **Expected:** canvas
      preview updates to match.
- [ ] Hard-reload the page (Cmd-R / phone pull-to-refresh) while the
      empty headline is in localStorage. **Expected:** page renders
      without crash; the empty headline is restored from local
      draft; no error boundary.
- [ ] **Open DevTools console.** No unhandled `ZodError` should be
      logged at any point.

### Issue 2 — Vaul drawer keyboard handling (autosize + dvh)

**Mobile only** — needs an OS keyboard. Use a real phone or a
device emulator that surfaces the keyboard (Xcode Simulator,
Android emulator with on-screen keyboard). Desktop browser
preview can't reproduce.

The architecture (post-revision): Vaul's `repositionInputs={true}`
default is on; `<DrawerContent>` uses `max-h-[80dvh]` (autosize up
to 80% of dynamic viewport, which shrinks with the keyboard).
Critical to test BOTH short and tall inspector cases, since the
revision specifically addresses the tall case the first fix-up
short-circuited.

**Short content (Hero — 3 fields):**
- [ ] Open the page builder on the phone (375×812).
- [ ] Tap a Hero block → tap **Edit** → inspector drawer slides up.
      The drawer is **shorter than 80dvh** (height matches Hero's
      ~3 fields, not forced to 80%).
- [ ] Tap the **Headline** input. **Expected:** keyboard rises;
      drawer stays fully visible above the keyboard (with autosize
      it doesn't need to translate).
- [ ] Tap the **Subtitle** input. **Expected:** same — fully visible.
- [ ] Dismiss keyboard. **Expected:** drawer position unchanged.

**Tall content (test by adding a Links block + populating many rows):**
- [ ] Tap **+ Add block** → palette drawer opens → tap **Links**.
      Palette closes, inspector drawer opens with the new Links
      block. Add ~6+ link rows to make the form taller than 80dvh.
- [ ] The drawer caps at **80dvh** (it doesn't grow past that).
      Drag handle visible.
- [ ] **Scroll inside the drawer body.** Expected: you can reach
      the **"Add link"** button at the bottom of the form by
      scrolling. (Was broken in the second fix-up — fixed in the
      third by adding `min-h-0` + `h-full` to the inspector's
      with-block aside.)
- [ ] Tap a text input near the **bottom** of the form
      (e.g. label or URL on row 5+). **Expected:** Vaul scrolls
      that input into view *inside the drawer*. Drawer itself
      stays anchored at the bottom of the viewport.
- [ ] Tap a text input near the **top** of the form
      (e.g. heading). **Expected:** input remains visible (drawer
      may translate slightly but never above the viewport).
- [ ] Dismiss keyboard. **Expected:** drawer returns cleanly to its
      open position. No stuck-up state, no manual drag needed.

**Palette with many modules (sanity for the same min-h-0 fix):**
- [ ] Tap **+ Add block**. If the palette has more modules than
      fit in 80dvh, you should be able to scroll to reach
      lower-listed blocks.

**Page settings dialog (DialogDrawer mobile branch, autosize):**
- [ ] Top-bar kebab → Page settings → tap Title field → keyboard
      rises; same well-behaved scrolling. (Same `max-h-[Xdvh]`
      pattern as the inspector drawer.)

### Issue 3 — Links block tooltip no longer crashes

Mobile (375×812) and desktop:

- [ ] On the page builder, tap **+ Add block** → palette drawer
      opens → tap **Links** (or "Link tree"). **Expected:** palette
      closes, inspector drawer opens with the new Links block ready
      to edit. **No** `Tooltip must be used within TooltipProvider`
      error.
- [ ] Inside the Links inspector, tap the **Files** icon (page
      picker trigger) on a link row. **Expected:** the page picker
      dropdown opens. **No crash.**
- [ ] On desktop (1440×900): repeat the add-Links + open-page-picker
      flow. **Expected:** same — no crash. (This was a latent bug
      hit on mobile because the user happened to interact there
      first; desktop was equally vulnerable.)

### Sanity (desktop)

- [ ] At 1440×900 the three-pane builder is unchanged: palette 280 +
      canvas + inspector 360.
- [ ] PageSettingsDialog still opens as a centered Dialog on desktop
      (DialogDrawer's desktop branch — the drawer wrapper change is
      a no-op there).
- [ ] Hero edit/clear cycle works the same on desktop (no crash).

---

## Recently landed (archive)

(none yet)
