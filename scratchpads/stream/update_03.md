# update_03 — slice B: `packages/audio-ui` workspace

## Goal

Land the vendoring layer for audio-ui.xyz components so subsequent
slices can `import { AudioPlayer, ... } from "@modules-fm/audio-ui"`
without re-installing primitives or wiring shadcn each time. End-state
verified by mounting `<AudioPlayer>` in `apps/ui-smoke` and confirming
the engine reaches `isLoading` on play.

## What changed

- **`packages/audio-ui/`** — new workspace.
  - `package.json` — workspace manifest. Deps: `@base-ui/react`, `@dnd-kit/{core,sortable,utilities}`, `@phosphor-icons/react`, `@audio-ui/react` (added by the shadcn install — it's an actual npm package shipping the underlying primitives audio-ui's UI files compose), `class-variance-authority`, `clsx`, `tailwind-merge`, `cmdk`, `zustand`. Dev: typescript, tailwind, our shared tsconfig + tailwind presets.
  - `tsconfig.json` — extends `react-library`. **`declaration: false`** override (see Decisions §1).
  - `components.json` — shadcn config. **`style: "base-luma"`** + **`iconLibrary: "phosphor"`** to match audio-ui upstream. `@audio` registry pinned to `https://audio-ui.xyz/r/{name}.json`. Aliases scoped to `@modules-fm/audio-ui/*` so re-pulls drop into this workspace, not packages/ui. CSS source path points back at packages/ui's `globals.css` so tailwind's `@source` scan still picks up audio-ui classes when a consumer app imports the shared sheet.
  - `src/index.ts` — barrel re-exporting the player + sortable-list + store/types/`Track` type.
  - `src/lib/utils.ts` — local `cn()` helper (audio-ui sources expect `@/lib/utils`).
  - `src/components/audio/{player,fader,transport}.tsx` + `src/components/ui/sortable-list.tsx` + `src/lib/{audio-store,html-audio,web-audio}.ts` + `src/hooks/{use-audio,use-audio-provider}.ts` — pulled by `npx shadcn@latest add @audio/player --yes`. 9 audio-ui-owned files.
  - `src/components/{button,dialog,tooltip,dropdown-menu,toggle,badge,empty,avatar,scroll-area,spinner,command,item,separator,input,textarea,input-group}.tsx` — base-luma shadcn primitives, also pulled by the same shadcn add. Kept here (not lifted into packages/ui) — see Decisions §2.
- **`apps/web/next.config.ts`** — `transpilePackages` adds `@modules-fm/audio-ui`.
- **`apps/ui-smoke/next.config.ts`** — same.
- **`apps/ui-smoke/package.json`** — `@modules-fm/audio-ui: workspace:*`.
- **`apps/ui-smoke/app/audio-ui-smoke/page.tsx` + `AudioPlayerSmoke.tsx`** — new route mounting `<AudioPlayer>` with one SoundHelix public-domain track.
- **`scratchpads/stream/audio-ui-notes.md`** + **`update_01.md`** + **`update_02.md`** — workstream kickoff + research notes + design doc, written earlier in this session.

## Decisions made

### 1. `tsconfig.declaration = false`

The vendored `use-audio.ts` returns a value whose inferred shape leaks the underlying `HtmlAudio` class's private fields (`_load`, `_play`, `LOAD_TIMEOUT_NORMAL`, etc.) — `tsc` rejects that under `declaration: true` with `TS4094`. Two options: (a) edit the vendored source to declare an explicit return type, (b) turn off declaration files in this workspace. We pick (b): keeps upstream re-pulls clean. We don't ship .d.ts artifacts anyway — every consumer imports source via `transpilePackages`.

### 2. Reversal of update_02 §3.1: workspace **not** folder under `packages/ui`

The first attempt installed audio-ui into `packages/ui` directly (its `components.json` already had a `registries` field, and its existing radix primitives were named the same as audio-ui's deps). The install succeeded — shadcn skipped 13 "identical" primitives — but typecheck hit 10 errors in `player.tsx`:

> `Property 'render' does not exist on type 'IntrinsicAttributes & TooltipTriggerProps & ...'`
> `Property 'closeOnClick' does not exist on type 'DropdownMenuItemProps & ...'`

Audio-ui's `player.tsx` passes `render={<element>}` and `closeOnClick={false}` props that **only exist on the base-ui-flavoured ("base-luma" style) shadcn primitives**, not on the radix-flavoured ("new-york" style) primitives we ship in `packages/ui`. The two styles diverge at the API level, not just visually.

Putting audio-ui in its own workspace with `style: "base-luma"` lets the shadcn CLI install fresh base-luma primitives alongside the audio components — they happily compose because they share the API. Our radix primitives in `packages/ui` are untouched. The two component sets coexist; consumers pick whichever set's import path is shorter for the surface they're building.

This means a small amount of duplication (button, dialog, tooltip, etc. exist twice in the repo) — that's the cost of mixing two shadcn styles in one project. We weighed it against (a) replacing all our radix primitives with base-luma (huge blast radius across every dashboard surface), (b) hand-editing every audio-ui source on copy (kills the upstream re-pull story). Duplication is cheapest.

Update_02.md §3.1 is now stale — the new-workspace decision was correct after all, just for a different reason than originally stated. Will reconcile in a small documentation pass next session (or fix in flight).

### 3. CSS source path

`components.json.tailwind.css` points at `../ui/src/styles/globals.css` rather than a fresh stylesheet inside `packages/audio-ui`. Two reasons: (1) tailwind v4's `@source` directive in that file already scans `packages/**`, so audio-ui classes get picked up automatically; (2) keeping the CSS layer single-rooted means tenant theming applies to audio-ui surfaces without per-workspace plumbing. The `globals.css` doesn't yet declare audio-ui's bespoke CSS variables (`--audio-player-*`); slice E will add them.

### 4. Smoke route stays in `apps/ui-smoke`

Mounted at `/audio-ui-smoke`, separate from the home `/` route's existing UiPrimitivesDemo. No reason to clutter the home page with a player surface; future slices may want a dedicated route to iterate on player layout without affecting the primitives demo.

## Verification

- `pnpm typecheck` → 14/14 green (was 13/13 before; +1 from the new audio-ui workspace).
- `pnpm modules:check-mount-paths`, `check-vercel-json`, `check-module-routes` — none touched in this slice; expected green.
- `apps/ui-smoke` dev server (port 5199) — `/audio-ui-smoke` renders `<AudioPlayer>` with all expected slots: `0:00 / 0:00` time displays, prev/play/next buttons, volume control. Snapshot tree confirms the `slider` (Seek) is in the DOM.
- Click "Play":
  - Button aria-label flips `Play → Pause` (state machine wired).
  - localStorage `audio:ui:store` populated with `{ currentTrack: "SoundHelix Song 1", queueLen: 1, currentQueueIndex: 0, currentTime: 0 }` (zustand persist working).
  - Console shows zero errors, only Fast Refresh + React DevTools info.
  - The play icon swaps to a loading spinner, confirming the engine entered `isLoading`. The track URL never finishes loading because the headless preview Chromium can't decode audio — that's a sandbox limitation, not a code defect. To fully exercise audio output, run `pnpm -F @modules-fm/ui-smoke dev` locally and visit `http://localhost:5199/audio-ui-smoke` in a real browser.

## Known cosmetic issues (deferred to slice E)

- Seek bar renders with zero visible width — audio-ui's CSS variables aren't styled in our `globals.css` yet. The slider element is in the DOM and accessible; the rail just has no fill until we add the tokens.
- Player container uses default base-luma neutral colours, doesn't yet harmonise with our tenant theme. Same root cause; same fix.

These don't block slice C (module skeleton) or D (mock data) — they're pure CSS adjustments at the surface where the player gets rendered into a tenant page.

## Open questions / blockers

- **Updating audio-ui sources in the future.** The shadcn CLI overwrites files when re-run with `--overwrite`; if we ever hand-edit a vendored file (we shouldn't — but emergencies happen) we'd lose those edits. Recommendation locked in `index.ts` header comment: never edit `src/components/audio/*` or `src/lib/{audio-store,html-audio,web-audio}.ts` or `src/hooks/use-audio*.ts`; all extensions go in fresh files alongside.
- **Bundle size on tenant sites.** The audio-ui store + engine is ~30KB minified pre-gzip per a quick eyeball. Acceptable when the module is enabled; should be fully tree-shaken when it isn't (the `tenant.enabledModules.includes('stream')` branch in `s/[host]/layout.tsx` won't import the provider). Slice E will verify with a `next build --analyze` (or equivalent) once the layout integration lands.

## State

complete — workspace stood up, smoke-verified, ready for slice C
(stream-module skeleton + manifest + registry).

## For the next session

Read `stream/update_01.md` (slice plan) + `stream/update_02.md` (UX
design) + this update. Slice C: create `packages/modules/src/stream/`
with manifest declaring `slug: 'stream'`, mount path `/music`, all
five capability surfaces (blocks, routes, server, schema, settings).
Register in `MODULE_REGISTRY` + `routers.ts` (router stub returning
empty arrays so the oRPC tree compiles). Run `pnpm modules:sync` to
upsert the catalog row + regenerate `mount-paths.ts` + write the
route shims. Drift checks must stay green. **No real schema in this
slice** — `schema.prefix: 'm_stream_'` is declared in the manifest
but `schema.ts` is absent or empty; tables land in slice F.

Pre-flight:
- `supabase status` (run `supabase start` if not up)
- `ln -sf /Users/patmw/dev/modules-fm/.env.local .env.local` if the worktree's symlink is missing (modules:codegen needs env vars)
- `pnpm install --frozen-lockfile`
- `pnpm typecheck` should be 14/14 green at entry (this slice's tip)
