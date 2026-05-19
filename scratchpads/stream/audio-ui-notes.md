# audio-ui.xyz — local notes

Source: `https://audio-ui.xyz/llms-full.txt` (saved at `/tmp/audio-ui-llms-full.txt`
during research, not committed). The site exposes `/llms.txt` (index) and
`/llms-full.txt` (~33k tokens of full docs) — re-fetch with
`/usr/bin/curl -sL` if these notes go stale. WebFetch flaked on the page
URLs in this session; the llms-* endpoints are the reliable source.

GitHub: <https://github.com/ouestlabs/audio-ui>

---

## What it is

A shadcn-style "copy & own" component collection for **audio UIs in React**.
Built on top of shadcn/ui + Tailwind v4 + base-ui + dnd-kit + zustand.
**Not an npm package.** You install via the shadcn CLI pulling from a
custom registry; the source files land in your project and you edit them.

The project's stated philosophy: open code, composition, beautiful
defaults, AI-ready (well-named slots, predictable component shapes).

---

## Install model — important for us

Components are fetched from a **custom shadcn registry**. The registry
URL is `https://audio-ui.xyz/r/{name}.json`. Setup:

```jsonc
// components.json
{
  "registries": {
    "@audio": "https://audio-ui.xyz/r/{name}.json"
  }
}
```

Then `npx shadcn@latest add @audio/player` fetches `player.json` and
materialises the source files (and any shadcn primitives it depends on).

Style preset declared in their docs is `"style": "base-luma"` and
`"iconLibrary": "phosphor"`. **Our project uses lucide and `style:
"new-york"`** (per existing components.json) — we will need to either
adapt copy-pasted source to use lucide icons, or accept phosphor as an
extra icon dep just for stream-module surfaces. Decision deferred to
slice planning; least-friction path is probably: add `@phosphor-icons/
react` since the audio-ui code peppers phosphor icon imports throughout.

The components.json `aliases` they expect mirror ours (`@/components`,
`@/lib`, `@/hooks`). One difference: audio-ui copies into
`components/audio/*` which doesn't fit our package layout. We'll
either:
- (a) install the audio-ui registry into a dedicated **`packages/audio-ui`** workspace (preferred — keeps `packages/ui` clean) and re-export from there; or
- (b) install into `packages/ui/src/audio/*` and add a barrel.

(a) is cleaner because audio-ui owns its own sub-deps (zustand, base-ui, phosphor) that the rest of `packages/ui` doesn't need.

## Required runtime deps (manual install path)

When the CLI adds `@audio/player`, it pulls these transitively. For
reference / pinning:

- Runtime npm packages: `@phosphor-icons/react`, `class-variance-authority`, `@base-ui/react`, `zustand`, `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`
- shadcn primitives the player depends on: `avatar`, `badge`, `button`, `command`, `dialog`, `dropdown-menu`, `empty`, `item`, `scroll-area`, `spinner`, `toggle`, `tooltip`
- audio-ui sub-components the player depends on: `fader`, `transport`, `sortable-list`, `store`, `html`, `use-audio`, `use-audio-provider`

Tailwind v4 is required. Our repo is already on Tailwind v4 (seed migration history confirms), so we're fine.

`@dnd-kit/*` is **already in the repo** (the `links` block uses it for reorder, and the page builder reuses the same package). No new big dep there. The big new ones are zustand + base-ui + phosphor.

---

## Component map

### `audio-player` (`/docs/components/player`) — **the main one**

Single file (`components/audio/player.tsx`) exporting many composable
sub-components. Key sub-components and props:

- **`AudioPlayer`** — container.
  - `tracks?: Track[]` — when provided, self-provisions an `AudioProvider`. Otherwise expects an outer `AudioProvider`.
  - `variant: "default" | "ghost" | "outline"`, `size: "sm" | "default" | "lg"` via CVA.
- **`AudioProvider`** — wires HTMLAudioElement to the zustand store (event listeners, retries, preloading, restoration). Mount once at app/page root for shared playback session across multiple players.
- **`AudioPlayerControlBar`** — `variant: "compact" | "stacked"`. Lays out controls in a row or 2-row stacked layout (transport on top, buttons + volume below).
- **`AudioPlayerControlGroup`** — flexbox row wrapper for control clusters.
- **`AudioPlayerPlay`** — play/pause with built-in spacebar shortcut + spinner during loading.
- **`AudioPlayerSkipBack` / `SkipForward`** — track navigation.
- **`AudioPlayerRewind` / `FastForward`** — ±10s seek; auto-disabled for live streams.
- **`AudioPlayerSeekBar`** — Transport-based seek with buffered-range visualisation; locked to 100% for live streams.
- **`AudioPlayerTimeDisplay`** — `remaining?: boolean`. Shows live indicator on streams.
- **`AudioPlayerVolume`** — dropdown with horizontal Fader.

### Tracks

- **`AudioTrack`** — single row. Props: `trackId | track`, `index`, `onClick`, `onRemove`, `media: "cover" | "drag-handle" | "drag-handle-with-cover" | "index"`, `actions: "none" | "play-pause" | "remove" | "play-pause-with-remove"`.
- **`AudioTrackList`** — list/grid of tracks. Props: `tracks?` (controlled) or store-mode (omit), `mode: "static" | "sortable"`, `media: "cover" | "index"`, `actions`, `variant: "default" | "grid"`, `filterQuery`, `filterFn`, `onTrackSelect`, `onTrackRemove`, `emptyLabel`, `emptyDescription`.
- **Sortable constraint:** drag-reorder only writes to the store when the list is unfiltered AND in store mode. Controlled-list reorder is the caller's job.

### Queue

- **`AudioQueue`** — full-queue dialog with search + selection + remove + dnd reorder. Drag disabled while a search filter is active.
- **`AudioQueueShuffle`** / **`AudioQueueRepeatMode`** — toggles. Persisted to localStorage.
- **`AudioQueuePreferences`** — dropdown combining repeat + insert mode (`first | last | after`).

### Playback speed

- **`AudioPlaybackSpeed`** — dropdown. Default speeds: 0.5×, 0.75×, 1×, 1.25×, 1.5×, 2×. Disabled on live streams.

### Other UI primitives in the registry

- `channel-strip` — mixer-style column chrome
- `fader` — linear slider (gain/parameter)
- `knob` — rotary control
- `transport` — timeline with buffered range + thumb + scrub
- `xypad` — 2D control surface
- `sortable-list` — dnd-kit-backed sortable. **Building blocks: `SortableList` (items + onChange + renderItem), `SortableItem` (id wrapper), `SortableDragHandle` (button extension).** Good fallback if we need sortable rows outside the AudioTrackList shape.

### Library files (non-UI)

- **`audio-store`** (`lib/audio-store.ts`) — zustand store. State buckets: Playback (isPlaying, isLoading, isBuffering, isError), Current Track (currentTrack, currentTime, duration, progress, bufferedTime), Queue (queue: Track[], currentQueueIndex), Controls (volume, isMuted, repeatMode, shuffleEnabled, insertMode). Actions cover play/pause/seek/next/previous/setQueueAndPlay/addToQueue/removeFromQueue/moveInQueue/setQueue/clearQueue/setVolume/toggleMute/changeRepeatMode/shuffle. **Persists** a subset to localStorage under key `audio:ui:store`: currentTrack, currentTime, currentQueueIndex, queue, volume, isMuted, repeatMode, shuffleEnabled, insertMode.
- **`html-audio`** (`lib/html-audio.ts`) — `$htmlAudio` singleton wrapping the HTMLAudioElement: load/play/setVolume(fade) /retries/event listeners. Server-safe (`canUseDOM()` guards). Live-stream detection by NaN/Infinity duration.
- **`use-audio` / `use-audio-provider`** — React hooks bridging singleton ↔ store ↔ components.

---

## `Track` shape

```ts
type Track = {
  id: string | number;
  url: string;
  title?: string;
  artist?: string;
  artwork?: string;        // single cover URL
  images?: string[];       // multiple images (hero/gallery)
  duration?: number;       // seconds
  album?: string;
  genre?: string;
  live?: boolean;
  [key: string]: unknown;  // extensible
};
```

Our DB row will have a superset of this (tenantId, slug, mime, bytes,
publishedAt, etc.). `useData` hook in each block converts `m_stream_*`
rows → audio-ui `Track` objects at render time.

---

## Notable behaviours / gotchas

- **Spacebar global shortcut** baked into `AudioPlayerPlay`. If we have multiple page-builder hero-style players on a tenant page (e.g. featured-album block + global mini-player), only one should mount the play button to avoid double-trigger. Or scope via stopPropagation. Worth flagging for the design pass.
- **`tracks` prop on `AudioPlayer` self-provisions a provider** — so a single block (e.g. an album-player block) works standalone without root mounting. Good for the page-builder model.
- **Shared session** = mount one `AudioProvider` at the `s/[host]/layout.tsx` level so multiple blocks on the same tenant page share the same playback. Persisted across navigations within the tenant site via localStorage.
- **Live streams**: seek/rewind/fast-forward/playback-speed all auto-disable. Useful if we ever support DJ-style live broadcasts later.
- **Performance**: docs explicitly recommend granular zustand selectors. Components subscribe to specific slices, not the whole store. Our blocks should follow the same pattern.
- **`data-slot`** attributes on all components (`audio-player`, `audio-player-button`, `audio-seek-bar`, `audio-track`, `audio-track-list`, `audio-queue-trigger`) — clean styling hooks for theme overrides.
- **`data-current="true"`** on the active `AudioTrack` — useful for highlighting in our list blocks.
- **Sortable `AudioTrackList`** only writes to the store when unfiltered + in store mode. For our **dashboard album-editor** sortable, we'll be in *controlled* mode (writing to a draft we POST), so we'll handle reorder via `onChange` ourselves and re-render the same list — same pattern as the page-builder uses today.

---

## Fit with our architecture

Modules.fm-relevant takeaways:

1. **The Track shape composes naturally with `m_stream_tracks`** — a single oRPC procedure `stream.public.albumTracks({ albumSlug })` can return an array shaped exactly like `Track`, with `url` resolved via our existing asset/storage helper. No translation layer in the consumer.

2. **The audio engine is client-side only** — `AudioProvider` mounts an HTMLAudioElement. Our public tenant routes are RSC by default; the player tree must live under `'use client'`. Existing `links` and `shows` blocks already mix RSC `Render` + `'use client'` Editor; for `stream`, the Render itself will need to be a client island (or RSC shell + client child). Same pattern as a `featured-show` block but heavier.

3. **localStorage persistence** under `audio:ui:store` is **per-origin**. On `{slug}.localhost:3000` and on a tenant's custom domain, those are different origins → independent persistence. That's what we want (a fan listening on artist1.com shouldn't see leftover queue from artist2.com).

4. **No SSR concerns for the engine** — `canUseDOM()` guards mean the store imports cleanly on the server. We can ship the store and types in a server-safe module; only the AudioProvider mount needs `'use client'`.

5. **Module surface mapping (rough cut, expanded in update_02):**
   - **Blocks** that wrap audio-ui: `featured-album`, `track-list`, `mini-player`, `latest-release`, `discography`.
   - **Routes** (`/music`, `/music/albums/[slug]`, `/music/tracks/[slug]`) — use `AudioPlayer` at the layout level so playback persists across in-site navigation.
   - **Dashboard Manager** — track upload (uses our existing AssetPicker + a new audio-asset variant), album curation (sortable track list backed by audio-ui's `sortable-list` primitive directly, NOT the AudioTrackList — controlled mode is more natural for a draft editor).

---

## Open questions to resolve in update_02

- Do we vendor audio-ui into `packages/audio-ui` or `packages/ui/src/audio`? (Leaning packages/audio-ui — see install-model section above.)
- Do we accept phosphor as an additional icon library, or rewrite imports to lucide on copy? (Leaning accept phosphor for the audio-ui surface only; rewriting risks losing parity with future updates from upstream.)
- Site-wide vs per-block `AudioProvider` mount? (Site-wide if we ship a sticky mini-player; per-block if we don't. The mini-player is desirable, leaning site-wide mount in `s/[host]/layout.tsx` gated by `enabledModules.includes('stream')`.)
- Do we extend `assets` core table (already has mime/size/width/height) with audio-specific columns (durationSec, sampleRate, etc.) or store those on a `m_stream_tracks` row joined to `assets`? (Leaning: keep `assets` generic; put audio metadata on the track row.)
