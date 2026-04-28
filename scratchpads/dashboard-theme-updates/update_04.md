# update_04 — Slice C: visitor-toggleable mode on tenant sites (SCOPING)

## Status: doc only — no code

This update is the scoping document for the third item in the
workstream brief. Per the user, **scope only; don't action**. The
goal is to lay out the schema, render-path, FOUC, and UI changes
required so a future session can pick this up and ship without
re-deriving the design.

## Why now

`tenants.theme.defaultMode` today is single-valued: the artist
picks light or dark in `/dashboard/theme` and that's what
visitors get. Many tenants will reasonably want both modes
exposed to their audience with a runtime toggle. The deferral was
flagged in three places:

- [theme.mdx §8 — flagged follow-ups](../../apps/docs/content/docs/theme.mdx)
  ("User-toggleable dark mode on tenant sites").
- [scratchpads/theme-editor/update_01.md](../theme-editor/update_01.md)
  ("Class-based dark-mode toggle on tenant sites. v1 is
  preference-based; a future tenant-chrome slice can layer a
  `.dark`-class toggle without reshaping storage.").
- This workstream's [update_01.md](./update_01.md) row C.

The serializer (`@modules-fm/tenant/theme/serializeThemeToCss`)
already supports the dual-emit shape (slice B uses the same
`'light-only' + 'dark-only'` pattern for the dashboard chrome),
so the storage layer is a near-no-op. The actual scope here is
**runtime FOUC protection**, **the toggle UI affordance**, and
**dashboard-preview wiring**.

## Recommended path (one bullet per piece, not all alternatives)

### 1. Schema — add a single boolean

```ts
// packages/db/src/schema/core.ts
export type TenantTheme = {
  vars?: { light?: TenantThemeVarMap; dark?: TenantThemeVarMap };
  defaultMode?: 'light' | 'dark';
  /**
   * When true, the public site emits both light + dark CSS
   * blocks and supports a runtime mode toggle (cookie-driven,
   * FOUC-protected). When absent / false, behaviour matches
   * v1: only `defaultMode`'s CSS is emitted.
   */
  userToggleable?: boolean;
};
```

JSONB column → no migration needed. Validator in
`packages/tenant/src/theme.ts` gains an optional boolean key.
The Zod schema for `themeUpdateInputSchema` accepts it through.

`defaultMode` keeps its meaning when `userToggleable=true` —
it's the **initial** mode for visitors with no cookie. Returning
visitors get whatever their last choice was.

### 2. Public render — dual emit + FOUC-blocking inline script

Edit `apps/web/app/s/[host]/layout.tsx`. Three changes:

**a. Read the cookie + decide initial mode.** The current
`isDark = tenant.theme.defaultMode === 'dark'` becomes:

```ts
const cookieMode = (await cookies()).get('mfm_mode')?.value;
const userToggleable = tenant?.theme.userToggleable === true;
const initialMode: 'light' | 'dark' = userToggleable
  ? (cookieMode === 'dark' || cookieMode === 'light'
      ? cookieMode
      : tenant?.theme.defaultMode === 'dark' ? 'dark' : 'light')
  : (tenant?.theme.defaultMode === 'dark' ? 'dark' : 'light');
```

Cookie name `mfm_mode` (short, namespaced; not `theme` to avoid
colliding with `next-themes`'s key on the dashboard origin).
Scoped to the tenant host, NOT `.modules.fm` parent —
cross-tenant cookie sharing is a footgun (one tenant's choice
shouldn't follow the visitor to another tenant).

**b. Emit both modes' CSS when `userToggleable`.** Today's
`mode: 'light-only' | 'dark-only'` becomes a two-call
concatenation under `userToggleable`:

```ts
const css = userToggleable
  ? serializeThemeToCss(
      { vars: { light: fullLight } },
      { scope: ':root', mode: 'light-only' },
    ) +
    serializeThemeToCss(
      { vars: { dark: fullDark } },
      { scope: '.dark', mode: 'dark-only' },
    )
  : serializeThemeToCss(
      { vars: { [initialMode]: fullVars } },
      { mode: initialMode === 'dark' ? 'dark-only' : 'light-only' },
    );
```

Same shape slice B uses for the chrome — already covered by the
helper. SHADCN_DEFAULTS layering remains.

**c. FOUC-blocking inline script + `.dark` class on the wrapper.**
Today the layout wraps in `<div className="dark">{children}</div>`
when `isDark`. Under `userToggleable`, the class needs to be on
**`<html>`** (so the toggle block can flip it without re-running
the layout) and applied **before paint**. The script:

```html
<script
  dangerouslySetInnerHTML={{
    __html: `(function(){try{var c=document.cookie.split('; ').find(r=>r.startsWith('mfm_mode='));var m=c?c.split('=')[1]:'${defaultMode}';if(m==='dark')document.documentElement.classList.add('dark');}catch(e){}})()`,
  }}
/>
```

Goes in `<head>` (Next 15 supports inline `<script>` in App
Router layout). Runs synchronously before any DOM is painted.

**Caveat:** `apps/web/app/s/[host]/layout.tsx` is a route layout,
not the root layout. The root is `apps/web/app/layout.tsx` which
emits `<html lang="en" suppressHydrationWarning>` for the whole
app. To put a `.dark` class on `<html>` from a tenant-only path
without a global `<ThemeProvider>` listening on every origin, the
inline script approach is the right one — it modifies the
existing `<html>` directly, no provider needed.

### 3. The toggle UI — new `site-controls` module with `theme-toggle` block

Lowest-touch: a new module with one block. Artists drop it into
any page; clicking it sets the cookie + flips `<html>.dark`.

```
packages/modules/src/site-controls/
  manifest.ts            // { slug: 'site-controls', blocks: ['theme-toggle'] }
  blocks/
    theme-toggle.tsx     // renders the <ToggleTheme> primitive from @modules-fm/ui
```

Uses the same `<ToggleTheme>` from slice A but reads/writes the
`mfm_mode` cookie instead of localStorage:

```tsx
// packages/modules/src/site-controls/blocks/theme-toggle.tsx
'use client';
function setMode(next: 'light' | 'dark' | 'system') {
  document.cookie = `mfm_mode=${next}; path=/; max-age=${60*60*24*365}; samesite=lax`;
  if (next === 'system') {
    const sys = matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.classList.toggle('dark', sys);
  } else {
    document.documentElement.classList.toggle('dark', next === 'dark');
  }
}
```

**Tradeoff:** every page the artist wants the toggle on needs the
block dropped in. Forgetful artists end up with toggle-less
pages. v2 (out of scope here) introduces a "tenant chrome" — a
configurable site-wide header/footer slot that renders on every
page including module routes — at which point the toggle moves
there. Tenant chrome is its own architecture lift; flagging it
but **not** committing to it as part of this slice.

### 4. Dashboard previews — lift mode source to slice A's `<html>.dark` when `userToggleable`

Today the page builder canvas + standalone page preview both
call `computeDashboardPreviewAssetsFromSaved(tenant.theme)`,
which derives mode from `theme.defaultMode`. When
`userToggleable=true`, that's wrong — the artist needs to be
able to author / review the page in the same mode the visitor
will see when toggled. Per the user's brief:

> "when the dashboard is set to dark, the tenant previews (at
> page builder, page preview…) should set to dark, and when
> light, vice versa"

Plumbing:

- `computeDashboardPreviewAssets` already accepts an explicit
  `mode` arg — slice A's mode toggle exposes it through
  `useTheme().resolvedTheme`. The page builder canvas + preview
  route are RSCs, not client components, so they can't use the
  hook directly.
- Cleanest: pass the dashboard mode through a tiny client
  wrapper, OR read the next-themes localStorage key in the RSC
  (impossible — server has no access). The pragmatic answer is:
  - When `userToggleable=true`, the RSC emits BOTH modes' vars
    under `[data-theme-preview]` (using the same dual-emit) and
    the wrapper's `.dark` class is driven by a thin
    `<DashboardModeWrapper>` client component that reads
    `useTheme()` and applies `.dark` on the wrapper element.
  - When `userToggleable=false`, today's behaviour stays —
    single mode, no client wrapper.
- Theme editor's inline preview at `/dashboard/theme` keeps its
  own `<ModeSwitcher>` regardless of the flag (the artist
  explicitly wants to preview both while editing, decoupled from
  the dashboard).

### 5. Migration / rollout

- All existing rows have `theme.userToggleable` absent → behaviour
  unchanged. No data migration.
- Editor adds a Switch in the Other tab: "Allow visitors to
  toggle between light and dark". Saving sets `userToggleable`
  on the JSONB.
- Surface a soft warning in the editor when the artist enables
  the flag but `vars.light` or `vars.dark` is materially
  unconfigured (e.g. < 5 keys in either map). The flag still
  works; it's just visually weird.
- Theme editor's mode switcher already drives both `vars.light`
  and `vars.dark` independently, so the artist can configure
  both modes today without any flag change. No "you must
  configure dark first" ordering requirement.

## Risks + open questions

- **Cookie scope.** `path=/` on the tenant subdomain is the safe
  default. `domain=.modules.fm` would let a visitor's choice on
  one tenant follow them to another — almost certainly undesired
  (different brands, different palettes, different audiences).
  Custom-domain tenants get the same treatment via their own
  origin cookie. **Don't share across tenants.**
- **Inline script + CSP.** If we later add a Content Security
  Policy with `script-src 'self'`, the inline script breaks. The
  fix is a `nonce` on the `<script>` tag, generated per-request.
  Out of scope for the scope doc but worth noting before
  hardening.
- **`next-themes` on the tenant origin?** Tempting because it
  handles cookie / system / localStorage already. Don't —
  `next-themes` ships ~3KB of client code, every tenant page
  pays the cost, and it conflicts with the dashboard's
  `<ThemeProvider>` if anyone navigates between them via SPA
  (rare, but possible via dashboard preview iframes if those
  ever return). Inline script + cookie is ~200 bytes and has
  no provider state to leak.
- **Block-on-every-page vs site chrome.** Calling out again
  because this is the load-bearing UX question. v1 ships the
  block; v2 needs an artist-configurable site chrome before the
  toggle behaviour is reliable across module routes (e.g.
  `/shows`, `/shows/[slug]`). Without site chrome, a visitor on
  `/shows` can't toggle.
- **Module routes inheriting `<html>.dark`.** Module routes
  under `apps/web/app/s/[host]/(modules)/` share the same root
  layout as the home page, so the `.dark` class on `<html>`
  applies. ✓ No extra plumbing.
- **Custom domains.** Themes already apply per-host via
  `bustTenantCaches` invalidation; the cookie is set per-origin
  so each verified custom domain has its own cookie. No
  additional work.
- **Asset / logo / favicon.** If a tenant ships separate
  light/dark logos in the future (currently neither slot exists
  — logos are flagged as a follow-up in `theme.mdx` §8), the
  flag flips the rendered logo too. Designing this now is
  premature; flagging the dependency.
- **Dashboard preview wiring is the most code-touching part of
  this slice** — bigger than the public-side change. Estimate
  ~2 client components + RSC dual-emit changes in 3 places.

## Estimated implementation cost

| Piece | Effort |
|-------|--------|
| Schema + Zod validator | 0.5 hr |
| Public layout dual-emit + cookie + FOUC script | 1 hr |
| `site-controls` module + `theme-toggle` block | 2 hr |
| Editor's Switch + warning | 1 hr |
| Dashboard preview re-wiring (3 surfaces) | 3 hr |
| Tests + verification | 2 hr |
| Docs (theme.mdx, modules.mdx) | 1 hr |
| **Total** | **~10 hr / 1–1.5 days** |

Tenant chrome (the v2 path that makes the toggle reliable on
module routes) is **not** included — that's its own multi-day
slice with its own design questions.

## Recommended slicing if/when this lands

1. **Slice 1**: schema + public layout dual-emit + FOUC script.
   No UI yet — verify by setting `theme.userToggleable=true` via
   psql and inspecting the rendered HTML for both `<style>`
   blocks + the inline script.
2. **Slice 2**: `site-controls` module + `theme-toggle` block.
   Verify by enabling the module on the demo tenant and
   dropping the block onto `home`.
3. **Slice 3**: editor Switch + warning + dashboard preview
   re-wiring. Verify the full operator flow: flip the Switch,
   add the block, see the preview respond to the dashboard mode.

Each lands as its own PR. Slice 1 is a strict prerequisite;
slices 2 and 3 can be ordered either way.

## Pointers for the next session

- This workstream's `update_01.md` for the broader context.
- This file for the design.
- `apps/web/app/s/[host]/layout.tsx` and
  `packages/tenant/src/theme.ts` for the public render path.
- `apps/web/lib/theme-preview.ts` and the slice B implementation
  in `apps/web/app/(platform)/dashboard/layout.tsx` for the
  dual-emit pattern.
- `packages/modules/src/hero/` as the simplest module template
  to copy when scaffolding `site-controls`.

## State

complete — scoping document only. No code shipped. Hand-off
ready when the user wants to action this.
