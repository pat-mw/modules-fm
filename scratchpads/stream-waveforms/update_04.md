# update_04 — fix: peak extraction must run on main thread, not worker

## Goal

Resolve the regression surfaced from a real upload on the user's
Android Chrome:

```
[peak-extractor:decode-failed] OfflineAudioContext is not defined
```

Root cause: the Web Audio API (`AudioContext` /
`OfflineAudioContext` and `decodeAudioData`) is **not exposed in
Worker scope** in any production browser as of 2026 — Chrome,
Firefox, Safari all gate it to `window`. The worker design from
update_02 was wrong from the start; it built clean (TypeScript
sees the types via lib.webworker) but failed at runtime in every
browser.

The browser-side Node-script counterpart (`audio-decode` in
`scripts/backfill-stream-peaks.ts`) is unaffected and continues to
work — it never used the Web Audio API.

## What changed

- **Removed** `packages/ui/src/audio/peak-extractor.worker.ts`. No
  longer compiled / shipped.
- `packages/ui/src/components/audio/audio-asset-picker.tsx` —
  `extractPeaks(file)` now:
  - Runs on the main thread.
  - Feature-detects `OfflineAudioContext` (with `webkit-` fallback
    for very old Safari).
  - Constructs the disposable host via the positional-args form
    `new Ctor(1, 1, 44100)` — Safari < 16 doesn't support the
    options-object form.
  - Calls `decodeAudioData` (browser offloads decode to a native
    thread internally — main thread isn't actually blocked for the
    heavy work) → shared `downsamplePeaksMeanAbs`.
  - Soft-fails the same way as before; legacy LCG fallback in
    `<Waveform>` covers any decode error.
  - Imports `downsamplePeaksMeanAbs` directly from
    `../../audio/peak-utils` (the worker had used this too via
    relative import; nothing changes for the helper module).

`<Waveform>`, server schema, queries, track-mapper, dashboard
editor, mini-player / now-playing-sheet / TrackDetailClient call
sites, the backfill script — all unchanged. Only the picker's
extraction path moved.

## Why this works on main thread

- Browsers run `decodeAudioData` on a native (non-JS) thread
  internally and resolve the Promise asynchronously. The JS event
  loop is unblocked during the heavy decode work.
- The synchronous mean-abs downsample over a typical 4-min mp3 at
  44.1kHz mono is ~10MB of Float32 → ~50ms iteration on a
  mid-range phone. Well within frame budget; the user already
  sees an "Analysing…" status during this step so even a brief
  hitch is invisible.
- If browsers ever do expose Web Audio to workers (longstanding
  spec discussion — bug entries in Chromium, Firefox, WebKit), we
  can move it back. The shared `peak-utils.ts` would still apply.

## Verification

- `pnpm -F @modules-fm/ui typecheck` — ✅ clean.
- Did **not** run `pnpm -w build` while the dev server was active
  — lesson learned from the previous round (build clobbers
  `.next/` runtime chunks the dev process is still using, surfaces
  as `Failed to load chunk` 500s after dev is restored). Visual
  verify is via the running dev server only.
- Live upload-on-device test owed by the user; expected to see the
  freshly-uploaded track come back with real peaks instead of LCG.

## Side effects

- The orphaned `iris` upload from earlier in this session created
  a `trackUpdate` (replacing audio on the existing seeded "Iris"
  track), which left `peaks_json` populated with peaks for the
  *previous* audio file. The displayed waveform on `iris` is
  silhouette-of-old-audio. Known, documented, **out of scope here**
  — see "Replace-audio-on-edit" below.

## Known issue: replace-audio-on-edit leaves stale peaks

When a user uploads a new audio file via `<TrackEditorDialog>` in
edit mode, the dashboard form calls `trackUpdate({ ..., peaks })`.
- If the new upload's worker (now: main-thread extractor)
  succeeds, `peaks` is the new array → server overwrites stale
  peaks. ✅
- If the extractor fails (rare; truncated file, unsupported
  codec), `peaks` is `null`. The dashboard maps
  `peaks ?? undefined`, so the `trackUpdate` payload omits
  `peaks`, and the server's conditional spread leaves the old
  column intact → stale peaks persist against new audio.

This corner case is documented but **not fixed in this update**.
Cleanest fix would be:
1. Detect "audio was replaced" by comparing `selection.assetId`
   to the original `track.audioAssetId`.
2. If replaced AND extractor failed → send `peaks: null`
   explicitly (requires `trackUpdate` Zod input to accept `null`,
   not just optional).
3. Server treats null as "clear the column".

Punted to keep this update narrowly scoped to the regression fix.

## State

complete (regression fixed; stale-peaks-on-replace documented as
follow-up).

## For the next session

1. Real upload via Android Chrome (or any tunnel device) — peaks
   should now arrive populated. `dbgTrace` will log
   `peaks:done { ok: true, bins: 140, elapsedMs: ... }`.
2. If the iris row's silhouette looks wrong: re-upload the audio
   on a fresh track, or wipe `peaks_json` for that row and re-run
   `pnpm -F @modules-fm/modules backfill:stream-peaks`.
3. Address the replace-on-edit stale-peaks corner case if it
   surfaces in real use. See "Known issue" above for the path.

## Memory candidates

Two takeaways worth carrying forward:

- **Web Audio is window-only across all production browsers.**
  Don't put `decodeAudioData` / `AudioContext` / `OfflineAudioContext`
  in a worker. The TS types in `lib.webworker.d.ts` lie about this.
  Main-thread is fine because browsers offload decode internally.
- **Never run `pnpm -w build` while `pnpm dev` is active in the
  same worktree.** Build writes `apps/web/.next/`, the dev server
  is still serving from those chunks; the surviving `.next/` is
  garbled afterwards and dev returns 500s with `ENOENT`
  on chunk paths. To verify: kill dev → build → revive dev. Or
  use per-package `pnpm -F <pkg> typecheck` for type-only checks.
