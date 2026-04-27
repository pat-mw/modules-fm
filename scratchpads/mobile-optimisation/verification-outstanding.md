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

### Issue 2 — Vaul drawer no longer slides above viewport on keyboard

**Mobile only** — needs an OS keyboard. Use a real phone or a
device emulator that surfaces the keyboard (Xcode Simulator,
Android emulator with on-screen keyboard). Desktop browser
preview can't reproduce.

- [ ] Open the page builder on the phone (375×812).
- [ ] Tap a Hero block → tap **Edit** → inspector drawer slides up.
- [ ] Tap the **Headline** input. **Expected:** keyboard rises;
      drawer **stays anchored at the bottom**; the headline input
      scrolls into view *inside* the drawer's internal scroll
      container. The drawer's drag handle stays visible.
- [ ] Tap the **Subtitle** input (further down the form). **Expected:**
      drawer scrolls its inner content to keep the subtitle visible;
      the drawer itself does not translate.
- [ ] Dismiss keyboard (tap "Done" / scroll). **Expected:** drawer
      remains anchored. **No** stuck-up state requiring a manual
      drag-down to recover.
- [ ] Repeat on the **Page settings** dialog: top-bar kebab → Page
      settings → tap Title field → keyboard rises; same anchored
      behavior. (DialogDrawer's mobile branch inherits the wrapper
      default.)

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
