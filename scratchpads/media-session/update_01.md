# update_01 — Media Session API: native OS media controls

## Goal

When the modules.fm tab is playing audio on a phone, the system
notification (Android) and lock-screen / Control Center widget (iOS)
should show **track title, artist, album cover, and working
play/pause/next/previous controls** — like Spotify, Apple Music, or
SoundCloud. Right now the Android notification (screenshot in this
session's chat) shows only `modules.fm | pat.tailfdf1e6.ts.net:8486`
with a generic play/pause and a scrubber. No metadata, no artwork.

This is a **separate, scoped follow-up slice** — not part of the
stream workstream. Touches the audio engine in `packages/ui/src/audio`
which is shared across modules; the stream module just happens to be
the first consumer.

## What's missing

`navigator.mediaSession` is a W3C standard (Media Session API). It's
the bridge between a web audio element and the OS-level media
hardware: lock-screen widgets, notification panels, hardware media
keys (Bluetooth headphones, watch faces, car infotainment via
CarPlay / Android Auto).

```ts
navigator.mediaSession.metadata = new MediaMetadata({
  title: 'Track name',
  artist: 'Demo Artist',
  album: 'Album name',
  artwork: [
    { src: '<url>', sizes: '96x96', type: 'image/png' },
    { src: '<url>', sizes: '512x512', type: 'image/png' },
  ],
});

navigator.mediaSession.setActionHandler('play', () => audio.play());
navigator.mediaSession.setActionHandler('pause', () => audio.pause());
navigator.mediaSession.setActionHandler('previoustrack', () => store.previous());
navigator.mediaSession.setActionHandler('nexttrack', () => store.next());
navigator.mediaSession.setActionHandler('seekto', (e) => audio.currentTime = e.seekTime);

navigator.mediaSession.setPositionState({
  duration, position, playbackRate,
});

navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
```

A grep across the repo confirms zero usage:

```
grep -rn "navigator.mediaSession\|MediaMetadata\|setActionHandler" packages apps
# (no matches)
```

So OS-level media surfacing is entirely opt-in and we haven't opted
in. The browser falls back to a generic "Audio playing in this tab"
widget — the screenshot we have.

## Browser support (as of 2026-05)

| Surface | Coverage |
|---|---|
| Chrome / Edge (Android, Desktop) | ✅ all actions including `seekto`, `seekforward`, `seekbackward`, `togglemicrophone` |
| Safari (iOS 15+) | ✅ play / pause / nexttrack / previoustrack / seekto. Lock screen + Control Center + AirPods double-tap. |
| Safari (macOS) | ✅ |
| Firefox | ✅ basic actions; some seekto edge cases |
| Samsung Internet | ✅ Chrome-derived |

This is broadly safe everywhere. No polyfill needed; feature-detect
`'mediaSession' in navigator` and no-op otherwise.

## Where the integration lands

The audio engine is at `packages/ui/src/audio/`:

- `store.ts` — Zustand store. Holds `currentTrack: Track | null`,
  `queue: Track[]`, `isPlaying`, `currentTime`, `duration`,
  `repeatMode`, `shuffleEnabled`, dispatcher methods (`play`,
  `pause`, `next`, `previous`, `seek`).
- `use-audio-provider.ts` — the hook mounted by `<AudioProvider>`
  that boots the `<audio>` element and wires it to the store. Already
  subscribes to `currentTrack.id` and `isPlaying` changes via
  `subscribeWithSelector`. **The natural integration point.**
- `html-audio.ts` — the `Track` type (`{ url, title, artist, artwork,
  album, duration, ... }`). All the metadata Media Session needs is
  already here.
- `packages/modules/src/stream/client/track-mapper.ts` —
  `trackRowToTrack()` already populates `title`, `artist`, `album`,
  `artwork` (cover URL with album fallback), `duration`. **No data
  migration needed** — we have everything.

## Implementation plan (one slice)

### 1. New module: `packages/ui/src/audio/media-session.ts`

Pure, side-effect-y helper. Three exported functions that read from
the store + audio element:

```ts
export function syncMediaSessionMetadata(track: Track | null): void;
export function syncMediaSessionPlaybackState(isPlaying: boolean): void;
export function syncMediaSessionPositionState(
  currentTime: number, duration: number, playbackRate: number,
): void;
```

Each is a no-op if `'mediaSession' in navigator === false` or if
running server-side (`typeof window === 'undefined'`).

`syncMediaSessionMetadata` builds `new MediaMetadata({...})` from the
`Track`. Artwork array uses three sizes — the spec requires at least
one entry; multiple sizes let the OS pick:

```ts
artwork: track.artwork ? [
  { src: track.artwork, sizes: '96x96',   type: 'image/jpeg' },
  { src: track.artwork, sizes: '256x256', type: 'image/jpeg' },
  { src: track.artwork, sizes: '512x512', type: 'image/jpeg' },
] : [],
```

(In practice we serve a single image URL — the OS scales it. iOS
doesn't honour `sizes` strictly anyway. Listing three entries is the
widely-cited best practice but functionally equivalent to one for
us until we serve multi-size variants from the storage bucket.)

### 2. Wire it into `use-audio-provider.ts`

The provider already has the right subscriptions. Add three new
effects that call into the helper:

```ts
// On track change → set metadata + register action handlers.
useEffect(() => {
  syncMediaSessionMetadata(currentTrack);
  registerActionHandlers({
    play, pause, next, previous, seek,
  });
  return () => clearActionHandlers();
}, [currentTrack?.id]);

// On play/pause → flip playbackState.
useEffect(() => {
  syncMediaSessionPlaybackState(isPlaying);
}, [isPlaying]);

// On time/duration change → setPositionState. Throttle to ~once
// per second; the OS doesn't need 60Hz.
```

`registerActionHandlers` calls `navigator.mediaSession.setActionHandler('play', ...)`
etc. It must reference the latest dispatchers via refs (or accept
them as args) so we don't capture stale closures.

The action handler set should include:
- `play` / `pause` — straightforward.
- `previoustrack` / `nexttrack` — only register when the queue has
  prev / next available (else iOS shows them disabled correctly).
- `seekto` — when supported. Checks `e.fastSeek` for the optimistic
  variant.
- `seekforward` / `seekbackward` — optional; convenient on watches.
- `stop` — clears the queue. iOS lock screen sometimes shows it.

### 3. Artwork served must be CORS-allowed

The OS fetches the artwork URL from a privileged-ish context. Cross-
origin images need `Access-Control-Allow-Origin` headers (CORS) or
they're rejected silently. Stream tenant assets live in the public
`tenant-assets` Supabase Storage bucket — confirm Storage's
default response includes ACAO. If not, set the bucket's CORS config
to `*` for GET, or proxy through a Next route handler that adds the
header. **Risk to verify before shipping.**

Audio files are private and signed — but those don't need CORS for
Media Session; only the artwork URL goes through the OS.

### 4. Position state — be careful with seekto

`navigator.mediaSession.setPositionState()` powers the scrubber on
the lock screen. Calling it more often than ~once per second does
nothing useful. Wire it from a `setInterval(1000)` while playing,
not from the per-frame `timeupdate` event.

`seekto` action handlers receive `MediaSessionActionDetails.seekTime`
in seconds. Map to `audio.currentTime = e.seekTime` and let the
store's existing `syncTime` flow propagate.

### 5. Edge cases to handle

- **No `currentTrack`** (queue empty): `metadata = null`,
  `playbackState = 'none'`. Clears the OS widget.
- **Tab backgrounded then resumed**: handlers must survive. They're
  registered on `navigator.mediaSession`, which is page-scoped and
  persistent across `visibilitychange`. Safe.
- **iOS PWA / standalone mode**: the API works in both browser tab
  and PWA install. PWA gets richer "now playing" affordances on
  iOS 17+.
- **Live streams** (`isLiveStream === true` in `html-audio.ts`):
  `setPositionState` should not be called when `duration === Infinity`.
  Set `playbackState = 'playing'` only.
- **Scrubbing past `bufferedTime`**: don't touch — let the store's
  existing seek logic handle it.

### 6. Rough file diff

- **New** `packages/ui/src/audio/media-session.ts` — ~150 lines, the
  pure helper module.
- **Modify** `packages/ui/src/audio/use-audio-provider.ts` — three
  new effects, ~30 lines.
- **Modify** `packages/ui/src/audio/index.ts` — export the helper if
  any consumer needs to set custom metadata (unlikely; the provider
  covers all cases). Probably not exported.
- **Possibly modify** Supabase Storage CORS config (one-off ops, not
  code) — verify first.
- **Tests** — pure helper unit-tests with a stubbed `navigator`. The
  provider's effect wiring already has indirect coverage from
  existing playback tests.

## Sign-off gates

- [ ] Android Chrome notification (the screenshot we have) shows
      track title, artist, album cover, working play/pause and
      next/prev.
- [ ] iOS Safari lock screen shows the same on the in-tab and PWA-
      install flows. Scrubber and AirPods double-tap (next track)
      both work.
- [ ] Bluetooth headphone media keys advance / pause correctly.
- [ ] Closing the tab clears the OS widget (metadata clears).
- [ ] Returning from background after >5min doesn't lose action
      handlers (Chrome aggressively GCs detached handlers on iOS).

## Out of scope

- **Picture-in-Picture for music** — separate API
  (`document.pictureInPictureEnabled`); typically video-only.
- **Apple Music / Spotify branding**: that's a separate
  registration / partnership; nothing to do with Media Session.
- **Multi-quality artwork upload**: serving 96/256/512 variants from
  Storage would need a thumbnail pipeline. Defer until we see real
  user feedback that single-size artwork looks bad on a particular
  surface.
- **CarPlay / Android Auto-specific UX**: Media Session is the
  underlying API but those surfaces have their own affordances. Once
  the basic widget works, they tend to just work.

## State

planned — kickoff scratchpad. No code yet.

## For the next session

This is its own PR off `main` (or off whatever's current after the
stream PR #90 lands). Doesn't depend on any pending stream work —
the audio engine is shared and stable.

Pick this up by:

1. `pnpm install` + `pnpm modules:codegen` if dependencies changed.
2. Read the audio engine: `packages/ui/src/audio/{store,
   html-audio, use-audio-provider}.ts`.
3. Implement the helper in `media-session.ts`.
4. Wire the three effects in `use-audio-provider.ts`.
5. Verify on real devices: Android Chrome via the existing
   `pnpm dev:mobile` tunnel (8486 → 3010 mapping) + iOS Safari.
   Tunnel-host caveats from the stream workstream still apply
   (`feedback_always_print_preview_urls.md`).
6. Commit small, push, PR.

Naming this slice **"K — native media controls"** if added back to
the stream workstream's slice plan; otherwise it's its own one-shot.
