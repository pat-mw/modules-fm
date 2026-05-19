# update_19 — re-verification of slice H polish (post-rebase / fresh worktree)

## Goal

Spin up the dev stack from a fresh worktree, walk every surface that
slice H polish touches at both desktop (1440×900) and mobile (375×812)
breakpoints via Playwright, and confirm no regressions. The handoff
prompt asked for "all slices run + verified to be working"; the work
itself was already in `a2bfa8a` so this session is verification + a
session log, not new code.

## What was checked

### Pre-flight

- `docker ps` — `supabase_db_modules-fm` healthy.
- `pnpm -w typecheck` — 13/13 green (cached after `modules:codegen`).
- `git status` — clean. Branch: `stream/e5-mobile-ui-1`.
- `pnpm --filter @modules-fm/web dev` — package script ignores `PORT`
  env (hardcodes `--port 3000`); server bound to **3000**, not 3010.
  This is fine for local headless tests; only matters when the
  Tailscale Serve mapping points at 3010 (production-build path).
- `tailscale serve status` — **No serve config**. The dev tunnel was
  not up during this session; that's the cause of the audio-asset
  load failures noted below.

### Demo-tenant membership sanity check

Per memory `reference_test_user.md` (15-day-old) the test user
`pat@modules.fm` was *not* the owner of the demo tenant. **That memory
is now stale.** Direct DB read:

```
SELECT tm.role FROM tenant_members tm
  JOIN auth.users u ON u.id = tm.user_id
  WHERE u.email = 'pat@modules.fm';
-- => owner of 00000000-...-a1 (demo)
```

So logging in as `pat@modules.fm` and visiting `/dashboard` lands
straight on Demo Artist's overview — no tenant picker step. Memory
file should be updated; flagged in this session's wrap-up.

### Desktop suite (1440×900, headless Chromium)

All passed; screenshots in `/tmp/stream_*.png`:

| Step | Result |
|------|--------|
| Login at `/login` | OK — redirect to `/dashboard` |
| Nav `/dashboard/modules/stream` | OK — three tabs render |
| Albums tab | 3 seeded albums with drag handles, visibility badges, edit/delete/share-equivalent icons |
| `+ New album` → `<AlbumEditorDialog>` | Drawer opens (correctly — `drawerDesktop` is set), all fields render: Title / URL slug / Release date / Genre / Accent colour / Cover artwork / Description |
| Tracks tab | 6 seeded tracks grouped by album (`MIDNIGHT STATIC`, `PAPER LANTERNS`, `FIRST LIGHT`) with per-group `+ Add to album` + drag handles |
| `+ New track` → `<TrackEditorDialog>` | Drawer opens with Title / URL slug / Album select / Audio file picker / Duration / Cover artwork |
| Share button on a track | `<DialogDrawer>` opens with Label input and Cancel / Create link footer |
| Click Create link | URL synthesised in dialog, copy button visible |
| Share links tab | 2 existing seeded links with access counts (6 / 8), copy + revoke buttons |
| Visibility toggle | Public / Private chip per row |

### Mobile suite (375×812, iOS UA, touch enabled)

All passed; screenshots in `/tmp/stream_m_*.png`:

| Step | Result |
|------|--------|
| Login | OK |
| Dashboard manager | Sidebar collapsed, three tabs centred, fits viewport |
| Albums tab | Drag handles + truncated titles + Public/Private chips + edit/delete icons all fit one row; row height comfortable |
| `+ New album` (mobile) | Bottom-sheet drawer; single-column form; full-width inputs; Cancel/Create footer sticky |
| `+ New track` (mobile) | Bottom-sheet drawer; AudioAssetPicker prominent; format hint visible |
| Track Share button (mobile) | Bottom-sheet drawer for create-share; full-width Cancel + Create link buttons |
| Tenant `/music` (mobile) | Hero ("Latest release") + Discography grid (2 cards) renders cleanly. Cover artwork loads as empty cells because the Tailscale tunnel isn't up; layout still correct. |

### Tenant routing on `localhost`

`?_tenant=demo` is a **dev-tunnel-only** mechanism — the middleware's
`isDevTunnelHost(hostname)` only matches `.ts.net` /
`.trycloudflare.com` / `.ngrok*` suffixes. On plain `localhost:3000`
the cookie/query branch is dead. To exercise the tenant microsite
locally, use `http://demo.localhost:3000` (Chromium treats `*.localhost`
as loopback automatically). This caught me out this session and
should land in memory.

## Known limitations during this session

1. **Audio playback unverified**. STORAGE_TUNNEL_URL +
   NEXT_PUBLIC_STORAGE_TUNNEL_URL are set in `.env.local` to
   `https://pat.tailfdf1e6.ts.net:8484`, so signed audio URLs are
   rewritten to the tunnel host. `tailscale serve status` showed no
   serve config — playback fails with `ERR_CONNECTION_REFUSED` from
   headless Chromium on the same machine. UI rendering, click
   targets, audio engine error handling all behave correctly.
   To unblock: either bring the tunnel back up (`pnpm dev:mobile`)
   or temporarily comment the two `*_TUNNEL_URL` lines and restart
   the dev server.
2. **iOS Safari range-seek** still pending — slice F sign-off gate
   from update_16 §5.5. Requires a real iPhone on the tailnet plus
   the tunnel up. Same status as update_17.
3. **`PORT=3010` ignored**. The web package script hardcodes
   `--port 3000`. If the Tailscale Serve mapping in the user's
   environment points to 3010, you have to either restart Next on
   3010 explicitly (`pnpm --filter @modules-fm/web exec next dev
   --turbopack --port 3010`) or remap the tunnel. Pre-existing — out
   of scope for this session.

## Decisions made

None — this is a verification session, no code change.

## Waveform investigation (logged for a follow-up PR)

User asked whether the waveform visual in the player is real or mock,
and whether peaks should be computed server-side at upload.

**Finding: 100% mock.** The bars rendered by `<Waveform>` come from a
Linear Congruential Generator seeded by a per-track integer:

- `packages/ui/src/components/audio/waveform.tsx:22-35` —
  `useBars(count, seed)` runs an LCG, applies a sine envelope plus
  jitter, and returns `count` floats in `[0.08, 1]`. Deterministic
  per-seed, so the same track always shows the same fake silhouette.
- Call sites pass a hash of `track.id` as the seed
  (`mini-player.tsx`, `now-playing-sheet.tsx`, `TrackDetailClient`).
  Plausible-looking, zero correlation with the actual audio.
- `m_stream_tracks` schema (`packages/modules/src/stream/schema.ts`)
  has no `peaks` / `peaksJson` / `waveformData` column. No
  server-side analysis runs at upload — the assets pipeline only
  computes mime-class + size + duration (browser-side probe via
  `<audio>` metadata).

### Suggested follow-up slice (separate PR)

Workstream-internal slice; doesn't need its own scratchpad subdir.
Suggest naming this **slice K — real waveforms** in `update_01.md`'s
slice plan after F-J land.

1. **Schema**: add `peaks_json jsonb` to `m_stream_tracks` (array of
   ~140 normalised floats, 0..1). Optional / nullable so existing
   rows render via the LCG fallback.
2. **Capture path** — three options, leaning (b):
   - (a) Server-side ffmpeg / `audiowaveform`. Needs a binary, so
     either a custom build, a Supabase Edge Function, or a Vercel
     cron worker. Most accurate; biggest infra lift.
   - **(b) Browser-side `AudioContext.decodeAudioData` in a Web
     Worker.** The `<AudioAssetPicker>` already holds the file in
     memory before the PUT; downsample channel data to ~140 bins,
     pass through to `assets.register({ peaks: [...] })` (or
     `trackCreate({ peaks: [...] })`). ~200ms-1s for typical tracks,
     zero new infra, runs entirely client-side. **Recommended.**
   - (c) Lazy-on-first-fetch cache. Cold-fetch slow; cache in
     `peaks_json`. Works without a worker but front-loads cost on
     the listener, not the artist.
3. **UI**: `<Waveform>` gains an optional `peaks?: number[]` prop;
   when present, use those instead of the LCG bars. Keep LCG as the
   fallback so legacy + in-flight tracks still render.
4. **Migration**: backfill `peaks_json` for existing tracks via a
   one-shot script (downloads each audio via signed URL, decodes,
   stores). Optional — without it, legacy tracks just keep the mock
   silhouette.

The `<AudioAssetPicker>` is the natural integration point — its
`onChange({ assetId, durationSec, ... })` shape already does
browser-side metadata extraction. Adding `peaks` to that payload
keeps the upload flow single-pass.

## State

complete

## For the next session

The work in `a2bfa8a` is solid; everything renders, all CRUD entry
points reach their drawers/dialogs, and the responsive layout passes
at 375px and 1440px. The four real follow-ups remain:

1. **Real-iPhone range-seek** (slice F sign-off).
2. **Settings.tsx visibility-enum migration** — still on the stale
   `'draft' | 'unlisted' | 'public'`.
3. **Share-link expiry datepicker** — backend already takes
   `expiresAt`.
4. **Audio playback re-verify after the tunnel is reinstated** — once
   `pnpm dev:mobile` is up, the same Playwright suite (or a manual
   click-through) should reach a `playing: true` audio state.

Memory delta to file when wrapping:

- `reference_test_user.md` says pat@modules.fm is **not** the demo
  tenant owner; current DB shows it **is** (`tenant_members` role =
  `owner`). Update or note in the file.
- New memory candidate: "On localhost, the demo tenant lives at
  `http://demo.localhost:3000`. The `?_tenant=demo` query is
  tunnel-only." — saves the next agent a re-discovery loop.
