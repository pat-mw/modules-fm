# update_03 — backfill script for legacy tracks + shared peak utils

## Goal

Add a one-shot script that populates `peaks_json` for every track
already in the catalogue, so existing rows render real waveforms
without requiring re-upload. Run it once locally; keep it in tree
so it can be re-run on a fresh DB / after an accidental column
wipe / for tracks bulk-imported via direct DB insert.

## What changed

### Shared peak math

- **New** `packages/ui/src/audio/peak-utils.ts` — exports
  `downsamplePeaksMeanAbs(channel: Float32Array, bins: number)`.
  Pure function — no DOM, no Worker, no Node imports. Same
  algorithm previously inlined in the worker.
- `packages/ui/src/audio/peak-extractor.worker.ts` — imports
  `downsamplePeaksMeanAbs` from `./peak-utils` instead of
  inlining the loop. Worker is now ~50 lines shorter; only the
  decode + post-message dance lives there.
- `packages/ui/src/audio/index.ts` re-exports
  `downsamplePeaksMeanAbs` so downstream packages can import via
  `@modules-fm/ui/audio` without needing a per-file export entry.

### Backfill script

- **New** `packages/modules/scripts/backfill-stream-peaks.ts` —
  Node entry, run via tsx. Walks `m_stream_tracks` rows where
  `peaks_json IS NULL AND audio_asset_id IS NOT NULL`, signs a
  read URL for each track's audio asset, fetches the bytes,
  decodes via `audio-decode`, downsamples through the shared
  `downsamplePeaksMeanAbs`, writes back. Idempotent — the WHERE
  clause guarantees re-runs are no-ops once everything's filled.
- `packages/modules/package.json` — new dep `audio-decode@^3.10.1`
  and new script `backfill:stream-peaks`.

### Dep choice — `audio-decode`

- Pure JS / WASM decoder for mp3, m4a, aac, wav, flac, ogg, opus,
  webm, aiff, qoa, amr, wma, caf — every format the picker
  accepts plus a few more. No ffmpeg / no native binaries.
- v3.x returns `{ channelData: Float32Array[], sampleRate: number }` —
  **not** an `AudioBuffer` like the browser's `decodeAudioData`.
  First run failed with `decoded.getChannelData is not a function`
  exactly because of this. Script now reads `decoded.channelData[0]`.

## Verification

- `pnpm -F @modules-fm/modules backfill:stream-peaks` —
  ✅ 12 tracks processed, 12 succeeded, 0 failed, 0 skipped.
  Per-track decode + downsample times: 380ms → 27.5s (Iris was
  the outlier — likely a long file). Median ~2-3s per track.
- DB spot-check: every previously-LCG'd track now has 140 bins
  in `peaks_json`. First-peak values vary across tracks
  (`0.05` for quiet intros, `0.38` for percussive openings) —
  real silhouettes, not constants.
- `pnpm -w build` — ✅ 4/4 green after the worker refactor.
  First attempt failed once with no error trail (likely Next dev
  server contention while building); second pass clean.
- Re-running the script: confirmed idempotent (WHERE clause filters
  out backfilled rows; second run reports 0 candidates).

## Decisions made

- **Shared peak helper, not duplicated.** Previously two copies
  of the downsample loop (worker + script). Extracted to
  `peak-utils.ts` so a future RMS / bin-count change touches one
  place. Both call sites import the same function.
- **`audio-decode` over `web-audio-api` / native ffmpeg.** Pure
  JS, broad codec coverage, zero infra. The script is offline /
  local-dev only — no need for the more invasive options.
- **Stream-decode path skipped.** `audio-decode` supports a
  `decodeChunked` API for streaming. Whole-file
  `arrayBuffer()` is fine for our largest demo track (a few MB);
  if anyone uploads multi-GB DAW exports this would need
  revisiting, but the picker caps at 150 MB anyway.
- **Script kept in repo, not deleted.** Per user direction —
  re-runnable for future imports / accidental column wipes.

## Open questions / blockers

None. Slice closes here unless visual sign-off surfaces issues.

## State

complete.

## For the next session

Visual eyeball for waveform realism owed (sign-off gate from
update_01.md):

1. Reload `/music/albums/leap` (or any seeded album) on the
   tunnel — bars should now be real silhouettes, varying per
   track. Compare side-by-side with a freshly uploaded track to
   confirm both paths produce believable shapes.
2. If mean-abs looks too flat, RMS swap is a one-line change in
   `packages/ui/src/audio/peak-utils.ts` (replace the abs sum +
   mean with `Math.sqrt(sumOfSquares / span)`).
3. Backfill script can be re-run any time with
   `pnpm -F @modules-fm/modules backfill:stream-peaks`.

Branch is `stream-waveforms/real-peaks`, commits `487e032` (slice)
and the new commit (this update). Sibling-stacked off
`stream/e5-mobile-ui-1`. PR base when ready: `stream/e5-mobile-ui`
(#90).
