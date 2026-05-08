# update_02 — implementation: peaks_json + worker + UI

## Goal

Land the slice planned in `update_01.md`: replace the LCG-mocked
`<Waveform>` bars with real per-track peaks extracted at upload
time in a Web Worker. Persist as `peaks_json jsonb`. Keep the LCG
path as the legacy fallback so existing rows still render.

## What changed

### Schema + migration

- `packages/modules/src/stream/schema.ts` — added
  `peaksJson: jsonb('peaks_json').$type<number[]>()` to
  `streamTracks` (nullable).
- `packages/db/drizzle/0008_dark_zarek.sql` — generated migration:
  `ALTER TABLE "m_stream_tracks" ADD COLUMN "peaks_json" jsonb;`.
- `pnpm -F @modules-fm/db db:migrate` applied locally.

### Server

- `packages/modules/src/stream/server/types.ts` — `TrackRow` gains
  `peaks: number[] | null`.
- `packages/modules/src/stream/server/queries.ts` — both row-build
  paths (`buildTrackRows` for the standard reads, plus the inline
  build in `loadAllTracks`) now project `peaksJson` → `peaks`.
- `packages/modules/src/stream/server/share-links.ts` — same
  projection in the track-share resolver. Caught by TS at build
  time (good; the type's strict).
- `packages/modules/src/stream/server/orpc.ts` —
  - `peaksInput = z.array(z.number().min(0).max(1)).length(140)`.
  - Added `peaks: peaksInput.optional()` to `trackCreate` /
    `trackUpdate` inputs.
  - `trackCreate` persists `peaksJson: input.peaks ?? null`.
  - `trackUpdate` extracts `peaks` separately and only writes
    `peaksJson` when `peaks !== undefined`, so omitting peaks on
    edit doesn't wipe existing data (the dashboard editor's
    edit-mode prefill leaves `peaks: null` for "no fresh upload",
    and we want that to NOT touch the column).

### Worker + picker integration

- **New** `packages/ui/src/audio/peak-extractor.worker.ts` —
  receives `{ file, bins }` → `OfflineAudioContext.decodeAudioData`
  → `downsample()` (mean-of-abs values per bucket, normalised to
  the loudest bin) → posts `{ ok, peaks }` or `{ ok: false, error }`.
  Channel 0 only. Defensive bin-count guard (`<= 4096`).
- `packages/ui/src/components/audio/audio-asset-picker.tsx`:
  - New `extractPeaks(file)` helper that spawns the worker via
    `new Worker(new URL('../../audio/peak-extractor.worker.ts', import.meta.url), { type: 'module' })`.
    Soft-fails to `null` on spawn / decode / worker errors and
    `dbgTrace`s every failure mode.
  - `Selection` type extended with `peaks: number[] | null`.
  - `handleFile` runs `probeAudioDuration` → `extractPeaks`
    sequentially (both compete for the file bytes; back-to-back is
    fine and keeps the worker thread saturated for one job).
    Status label shows `Analysing…`. Logs `peaks:done` with bin
    count + elapsed ms via `dbgTrace`.
  - `onChange` payload now includes `peaks`.

### Dashboard editor

- `packages/modules/src/stream/dashboard/TrackEditorDialog.tsx`:
  - `AudioSelection` type extended with `peaks: number[] | null`.
  - `trackToFormValues` (edit-mode prefill) sets `peaks: null` —
    we don't re-extract from existing assets, and the
    server-side conditional spread leaves the existing column
    intact.
  - `payload` adds `peaks: values.audio?.peaks ?? undefined` —
    `null ?? undefined === undefined`, so unchanged tracks omit
    the field; fresh uploads include the array.

### Audio engine type

- `packages/ui/src/audio/html-audio.ts` — `Track.peaks?: number[]`.
  The open `[key: string]: unknown` index already accepted it via
  cast, but typing the field explicitly removes the cast at every
  consumer.

### Track mapper + UI

- `packages/modules/src/stream/client/track-mapper.ts` — passes
  `peaks: row.peaks ?? undefined` into the engine `Track`.
- `packages/ui/src/components/audio/waveform.tsx`:
  - Old `useBars(count, seed)` hook → two pure functions:
    `generateLcgBars(count, seed)` (the old logic) and
    `fitPeaksToBars(peaks, barCount)` (identity when lengths
    match; nearest-neighbour resample otherwise; floors silence
    to a `0.04` hairline so quiet sections stay visible).
  - `WaveformProps.peaks?: number[]` added.
  - `bars` is a single `useMemo` that picks peaks-or-LCG. Avoids
    the conditional-hook anti-pattern.
- Call sites updated to pass `peaks`:
  - `packages/ui/src/components/audio/mini-player.tsx` —
    `MiniPlayerProps.peaks` added; `LiveMiniPlayer` reads
    `currentTrack.peaks` and threads it through.
  - `packages/ui/src/components/audio/now-playing-sheet.tsx` —
    `peaks={currentTrack.peaks}` directly.
  - `packages/modules/src/stream/routes/TrackDetailClient.tsx` —
    `peaks={track.peaks ?? undefined}`.

## Decisions made

- **Mean-abs over RMS for v1.** Cheaper (no sqrt per sample); the
  bars are decorative, not analytical. One-line swap if the user
  feedback ever asks for it.
- **Channel 0 only**, not L+R averaged. Indistinguishable at 140
  bins on stereo audio, saves an allocation per frame.
- **`OfflineAudioContext`, not `AudioContext`.** Available in
  workers across all modern browsers (Chrome / Safari / Firefox);
  doesn't require user-gesture activation. Passes a
  decode-only-host with `length:1, sampleRate:44100` (always
  accepted; we never render).
- **`null ?? undefined` in TrackEditor payload** — distinguishes
  "no fresh upload" (omit, server keeps existing column) from
  "fresh upload, decode failed" (also omit, since `peaks` never
  comes through as `null` from the picker — only `null | number[]`
  on the picker selection, which becomes `undefined | number[]`
  here via nullish-coalescing). `trackUpdate`'s conditional spread
  is the contract.
- **140 bins fixed at server.** `z.array(...).length(140)`. Future
  bin-count change needs a schema migration, deliberate.
- **Skipped backfill.** Legacy rows (no `peaks_json`) render via
  LCG. Not a regression; same visual as today.

## Verification

- `pnpm -F @modules-fm/db db:generate` — clean migration, just
  the one `ALTER TABLE … ADD COLUMN`.
- `pnpm -F @modules-fm/db db:migrate` — applied.
- `pnpm -w build` — ✅ 4/4 successful, 1m8s. Caught one missing
  field in `share-links.ts` on first pass; fixed and re-ran.
- Worker bundling through Next 15 + Turbopack: zero config
  needed, the `new Worker(new URL(...), { type: 'module' })`
  syntax compiled fine (no warnings, no errors). Worth a memory
  note for future workers.

Visual / behavioural verification still owed by the user — I
can't tell from CI whether bars track audio dynamics. Sign-off
gates from `update_01.md`:

- [ ] New upload → bar shape visibly tracks song dynamics.
- [ ] Legacy track (no `peaks_json`) → identical to before
      (LCG silhouette).
- [ ] Worker time on a typical 4-min mp3 < 2s. `dbgTrace` logs
      elapsed ms via `peaks:done`.

## Open questions / blockers

- **`AudioContext` instead of `OfflineAudioContext`?** Some
  Safari versions historically had quirks with promise-form
  `decodeAudioData`. The promise form is officially supported
  since Safari 14.1 (2021). If real-iPhone testing surfaces
  issues, the fallback is callback-form on a regular
  `AudioContext` — same logic, slightly more wrapping.
- **Backfill script** for legacy tracks deferred (kickoff §6
  optional). Not needed for the slice to ship.

## State

complete (code-side) — visual sign-off owed.

## For the next session

Pick this up by:

1. `pnpm dev` (already running for me at session-end if you don't
   restart) → upload a track in the dashboard track editor and
   eyeball the waveform on the now-playing sheet.
2. Compare with an existing seeded track — should still show the
   prior LCG silhouette since `peaks_json IS NULL` on those.
3. If it looks flat / spiky, swap mean-abs for RMS in
   `peak-extractor.worker.ts:downsample` (replace the abs sum +
   mean with `Math.sqrt(sumOfSquares / span)`). One line.
4. Optionally write a backfill script — the kickoff sketch is in
   `update_01.md` §6.

Branch is `stream-waveforms/real-peaks`, sibling-stacked off
`stream/e5-mobile-ui-1` (PR #90). PR base = `stream/e5-mobile-ui`
(#90), same as the parallel `media-session/native-controls`
branch.
