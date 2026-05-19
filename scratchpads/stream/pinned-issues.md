# Pinned issues — `stream` workstream

Issues we know about, deliberately deferred, and **must revisit before
slice E ships** (or sooner if they break something downstream).

---

## P1 — Theme-variable parity between audio-ui (base-luma) and our shadcn (new-york)

**Status (slice E audit — 2026-05-01):** preliminarily ✅. Audio-ui's player + fader + transport + button + dialog primitives all reference the standard shadcn token names (`--primary`, `--background`, `--card`, `--muted`, `--accent`, `--secondary`, `--border`, `--input`, `--ring`, `--foreground`, `--popover`, `--destructive` and their `*-foreground` pairs) — no bespoke `--audio-*` or `--player-*` variables in any of the files we vendored. Our `packages/ui/src/styles/globals.css` already declares the full shadcn token set, so a tenant theme override that targets `--primary` reaches the audio-ui surface at the cost of nothing extra.

**Still to do:** confirm in browser by enabling a tenant theme override that changes `--primary` (any non-default colour) on `demo.localhost` and visually checking that an `<AudioPlayerPlay>` button picks it up. If yes → close P1. If no → there's something else going on (different CSS layer cascade order, maybe the `@theme inline` mapping in globals.css).

**Risk if it turns out to fail anyway:** if audio-ui's base-luma primitives end up consuming CSS variables under different names than our shadcn new-york setup, **tenant theme overrides wouldn't reach the audio-ui surface**. A tenant could set `--primary` and watch every other surface change colour while the audio player kept its default. That breaks one of the core promises of the platform.

**What we know so far:**
- audio-ui's `components.json` declares `"baseColor": "neutral"` + `"cssVariables": true` — same shape as ours.
- Both styles come out of the same shadcn schema, so the variable namespace overlap is high (`--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--ring`, etc.).
- audio-ui ALSO exposes its own bespoke vars (`--audio-player-*`) for player-specific tokens — those need explicit handling, not theme inheritance.
- Whether base-luma uses `oklch()` vs `hsl()` formats, whether it splits foreground/background pairs the same way, whether it has different naming for surfaces (`--surface` vs `--card`?) — **not yet verified**.

**Action items (slice D or E, before merging):**
1. Diff `packages/audio-ui/src/components/*.tsx` against `packages/ui/src/components/*.tsx` for the duplicated primitives (button, dialog, tooltip, dropdown-menu, badge, avatar, command, item, scroll-area, toggle, empty, separator, spinner). Look at every `bg-*`, `text-*`, `border-*`, `ring-*` utility — these all resolve through CSS variables. Catalogue every variable each uses.
2. Diff that against `packages/ui/src/styles/globals.css`'s `:root` + `.dark` blocks. Any variable an audio-ui primitive references but globals.css doesn't define is a hole.
3. Map audio-ui's bespoke `--audio-player-*` and any other audio-ui-specific tokens into globals.css. Decide: do they pull from semantic tokens (`var(--primary)`)? Or do we ship sensible defaults that the tenant theme editor can override?
4. Validate the theme editor (`scratchpads/dashboard-theme-updates/...`) actually writes a CSS-variable override that reaches the audio player when the module is enabled. Verify on `demo.localhost:3000/music` (slice E surface).

**Why pinned (not fixed now):** slice B's deliverable was workspace + smoke-verified mount; the theme question is independent of whether the workspace builds. It will become urgent the moment a tenant enables `stream` AND has a custom theme — i.e. the moment slice E + the theme editor meet. Better to fix it once we have a real surface to verify against than to do it speculatively now.

---

## P2 — Duplication of shadcn primitives across `packages/ui` (radix) and `packages/audio-ui` (base-luma)

**What:** `button`, `dialog`, `tooltip`, `dropdown-menu`, `badge`, `avatar`, `command`, `item`, `scroll-area`, `toggle`, `empty`, `separator`, `spinner`, `input`, `textarea`, `input-group` exist in BOTH workspaces. The audio-ui copies are base-ui-flavoured (`render={...}` slot prop, `closeOnClick` etc.); the packages/ui copies are radix-flavoured (`asChild` etc.). Same names, different APIs.

**Why we did it (`stream/update_03.md` §2):** audio-ui's player.tsx hard-codes the base-ui idioms — typecheck failed when we tried to share packages/ui's radix primitives. Editing the vendored player would kill the upstream re-pull story; rewriting all our radix primitives to base-ui would have a huge blast radius across every dashboard surface.

**Cost:**
- Duplicated maintenance burden — but only when shadcn ships breaking changes, and even then the two surfaces upgrade independently.
- Bundle size on pages that use both surfaces — minor; the duplication is at the tsx source level, and tree-shaking should keep the consumed-set tight.
- Harder cross-component composition — e.g. you can't drop a packages/ui Button inside an audio-ui Dialog without two flavours of focus/portal behaviour fighting. In practice we don't expect this; the audio surface is self-contained.
- **Theme variable risk** — see P1. This is the real cost.

**Possible eventual fixes (none chosen yet):**
- (a) **Standardise on one style across the repo.** Pick base-luma (forces a rewrite of every consumer in packages/ui, big PR) or new-york (forces hand-editing audio-ui sources, kills re-pulls).
- (b) **Adapter shims** — keep both styles but write a thin shim in audio-ui that translates the base-ui idioms to our radix primitives at composition time. Risk: the shim gets stale every time audio-ui upstream changes its slot API.
- (c) **Accept the duplication permanently.** Treat audio-ui as a sealed sub-system. Document the boundary. Don't share primitives across it.

(c) is the current de facto choice. (a) is the right answer if the theme problem (P1) turns out to be expensive.

**Action items:** decide (a) vs. (b) vs. (c) once P1 is fully scoped. Document the decision in `apps/docs/content/docs/monorepo.mdx`.

---

## P3 — `publicTenantProcedure` doesn't normalise dev/preview hosts

**Risk:** any client-side caller of a `*.public.*` procedure on a dev or preview host will get `NOT_FOUND: Tenant not found for host` because the middleware splits the raw `Host` header on `:` and feeds it directly into `resolveTenant`. `resolveTenant` expects the canonical shape (`demo.modules.fm`), not the dev shape (`demo.localhost`) or preview shape (`demo---branch.vercel.app`).

**Source:** `packages/orpc/src/procedures.ts` `publicTenantProcedure`:

```ts
const tenant = await resolveTenant(host.split(':')[0]!);
```

The platform-level RSC path normalises via `parseHost` *first*, then passes the canonical host into the route — that's why `/music` SSR works on `demo.localhost`. The oRPC handler skips that step.

**Why we haven't hit it before:** `shows.public.*` are reachable via the API but `shows`' SSR route consumes its own queries directly (`loadUpcomingShows` in `shows/server/queries.ts`), and shows has no client-side blocks calling its public procedures over HTTP. Stream's slice E will be the first to need the HTTP path: client blocks (`featured-album`, `latest-release`, `discography-grid`, `track-list`, `mini-player`) all subscribe via tanstack-query for live editor previews per the architecture pattern shows uses for `upcoming-shows`'s `useData.ts`.

**Fix sketch:**

```ts
// packages/orpc/src/procedures.ts
import { parseHost } from '@modules-fm/tenant';
import { clientEnv } from '@modules-fm/env/client';

export const publicTenantProcedure = publicProcedure.use(
  async ({ context, next }) => {
    const rawHost = context.headers.get('host');
    if (!rawHost) throw badRequest('Missing Host header');
    const parsed = parseHost(
      rawHost.split(':')[0]!,
      clientEnv.NEXT_PUBLIC_ROOT_DOMAIN,
    );
    if (parsed.kind !== 'tenant') throw notFound('Not a tenant host');
    const tenant = await resolveTenant(parsed.host);
    if (!tenant) throw notFound('Tenant not found for host');
    // ...
  },
);
```

This drops the bare-localhost call path (`Host: localhost` → reserved subdomain → `kind: 'root'` → `notFound`) which is correct: `*.public.*` on a non-tenant host should 404 anyway.

**Action items:** apply the fix as the first commit of slice E (before any block code that depends on it). Add a smoke test (curl POST to `/api/orpc/modules/stream/public/albums` with `Host: demo.localhost` should return the 3 mock albums) to the verification step of slice E.

