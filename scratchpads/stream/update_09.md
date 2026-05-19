# update_09 — slice E.5 step 2: audio-specific primitives

## Goal

Add the audio-specific primitives that the routes (update_10) and the
dashboard catalog shell (update_11) will compose against. Pulls visual
language from `scratchpads/stream/module_stream/stream-kit-shadcn.jsx`
and `single-kit-shadcn.jsx` exactly — same Tailwind classes, same
shadcn token references, same per-album-accent treatment.

## What changed

### New files

- `packages/audio-ui/src/lib/hex.ts` — `hexToRgb(hex)` util used across
  the new primitives for accent gradients.
- `packages/audio-ui/src/components/audio/equalizer.tsx` — three-bar
  animated indicator. Keys off `@keyframes eq` from
  `audio-ui/styles.css` (lifted in update_08).
- `packages/audio-ui/src/components/audio/artwork.tsx` — `<Artwork>` +
  `<ArtworkPlaceholder>`. Shadow uses `--ms-artwork-shadow`.
- `packages/audio-ui/src/components/audio/waveform.tsx` — bar grid with
  played/pending split + accent-coloured playhead. Click-anywhere-to-seek
  via `onSeek(fraction)` callback.
- `packages/audio-ui/src/components/audio/track-row.tsx` — dense row;
  active+playing swaps the index for `<Equalizer>`. Auto-detects "with
  meta chips" mode when `comments`/`versions` props are present.
- `packages/audio-ui/src/components/audio/album-header.tsx` — hero with
  cover + meta + Play/Shuffle/+/Download/More buttons. Uses
  `@modules-fm/ui/components/button` + `…/separator`.
- `packages/audio-ui/src/components/audio/album-card.tsx` — three
  variants: `tile` (grid card with hover-Play FAB), `row` (compact
  horizontal item), `feature` (16:9 hero with blurred-cover bg).
- `packages/audio-ui/src/components/audio/mini-player.tsx` — exports
  both `<MiniPlayer>` (controlled, takes `playing`/`progress`/`onSeek`
  etc) and `<LiveMiniPlayer>` (auto-subscribes to `useAudioStore`,
  renders null when there's no current track).
- `packages/audio-ui/src/components/audio/video-frame.tsx` — 16:9 video
  surface with REC chrome + expand button + centred play FAB.
  Pure presentation; the actual `<video>` element is plumbed in slice G.
- `packages/audio-ui/src/components/audio/single-header.tsx` — hero for
  `/music/tracks/[slug]`. `mode: "cover" | "video-inline" |
  "video-fullscreen"`. Composes `<Artwork>` or `<VideoFrame>`.

### Modified

- `packages/audio-ui/package.json`: added `lucide-react` (matches
  project convention) + `@modules-fm/ui: workspace:*` (so primitives
  can compose against shadcn `Button`/`Separator`).
- `packages/audio-ui/src/index.ts`: exports all new primitives +
  `hexToRgb` util; comment block updated to explain the dual-family
  layout (vendored player vs. audio-specific surface primitives).

## Decisions made

### A. Controlled-by-default + a thin live wrapper

Every primitive that interacts with playback (Waveform, TrackRow,
AlbumHeader, MiniPlayer, VideoFrame, SingleHeader) is **controlled** —
takes `playing` / `progress` / `onTogglePlay` / `onSeek` as props. This
keeps the components testable and makes their dashboard-preview use
cases trivial.

The one exception: `<MiniPlayer>` ships with a sibling `<LiveMiniPlayer>`
that subscribes to `useAudioStore` and feeds props down. The persistent
mini-player on the tenant site uses `<LiveMiniPlayer>`; static previews
inside an editor would use `<MiniPlayer>` directly.

This is cleaner than the "if-prop-undefined-then-store-subscribe"
pattern from update_07's spec, because it avoids hidden re-render
coupling and keeps the props/store boundary explicit.

### B. Lucide icons, not Phosphor

The vendored `<AudioPlayer>` uses Phosphor (audio-ui.xyz convention).
The new primitives use Lucide to match the rest of the project
(`@modules-fm/ui` pulls Lucide). Both icon families coexist in the
package because the player can't trivially drop Phosphor — but the new
surface primitives use one icon family per file, no mixing.

### C. `@modules-fm/ui` becomes a dep of `@modules-fm/audio-ui`

`<AlbumHeader>` and `<SingleHeader>` use `<Button>` and `<Separator>`
from `@modules-fm/ui` because those need the same radix-new-york flavour
as the rest of the project (so tenant theme overrides cascade
correctly). Adding the workspace dep is cleaner than reinventing those
visuals or pulling them through audio-ui's internal duplicates (which
update_08 explicitly marked as internal-to-`player.tsx`).

No circular-dep risk: `@modules-fm/ui` doesn't import audio-ui.

### D. Track id can be string or number — normalise

`Track.id` in `lib/html-audio.ts` is typed `string | number`. The
`<LiveMiniPlayer>` derives a deterministic seed for the waveform from
the id, and the `accentByTrackId` callback expects a string. Both
paths convert via `String(currentTrack.id)`.

## Verification

- `pnpm -w typecheck` 14/14 green.
- No drift checks needed — no manifest/route/mount-path changes.
- Visual verification deferred to update_10 once routes consume these
  primitives. Standalone primitives have nothing to render against on
  their own.

## State

complete — all 9 primitives + hex util + barrel exports landed and
typecheck-green.

## For the next session (update_10)

- Add `accent: string` (hex) field to `AlbumRow` (in
  `packages/modules/src/stream/server/types.ts`) and seed accent values
  on the 3 mock albums (`mock-data.ts`).
- Rewrite `packages/modules/src/stream/routes/MusicIndex.tsx` to use
  `<AlbumCard variant="feature">` (latest release) + `<AlbumCard
  variant="tile">` grid for discography + `<TrackRow>` rows for
  singles.
- Rewrite `AlbumDetail.tsx` to use `<AlbumHeader>` + flat
  `<TrackRow>` list. Optional "More by {artist}" rail of
  `<AlbumCard variant="tile">` rows.
- Rewrite `TrackDetail.tsx` to use `<SingleHeader mode="cover">` (mock
  `videoUrl: null` keeps it cover-mode end-to-end).
- Replace `PersistentMiniPlayer.tsx` content with a thin wrapper around
  `<LiveMiniPlayer>` that accepts an `accentByTrackId` map built from
  the loaded albums.
- Re-skin all 5 blocks (`latest-release`, `featured-album`,
  `discography-grid`, `track-list`, `mini-player`) to compose the new
  primitives.
- Verification: `pnpm typecheck` 14/14 green; visit
  `demo.localhost:3000/music` and confirm the page matches the
  `module-stream-shadcn.html` mockup; the persistent mini-player
  appears after pressing Play.
