# update_01 — real waveforms via browser-side peak extraction

## Goal

Replace the LCG-mocked `<Waveform>` bars with real per-track peaks
extracted at upload time in a Web Worker. Bars become a true
silhouette of the audio (loud chorus tall, intro short) instead of
a pretty-but-unrelated hash output. Legacy tracks with no peaks
keep rendering via the existing LCG fallback, so this lands
without backfilling.

This is its own one-shot slice; doesn't fit cleanly into the
existing stream workstream's slice plan since slices F–J are about
data + share-link plumbing, while this is presentation + a small
schema add. New scratchpad directory `scratchpads/stream-waveforms/`
per the user's call.

## What's missing today

`packages/ui/src/components/audio/waveform.tsx:22-35` —
`useBars(count, seed)` runs an LCG seeded by a track-id hash, with
a sine envelope and jitter, producing bar heights deterministically
per track but with zero correlation to the audio content. Three
call sites (`mini-player.tsx`, `now-playing-sheet.tsx`,
`TrackDetailClient.tsx`) hash `track.id` as the seed.

`m_stream_tracks` has no `peaks` column. The upload pipeline
(`<AudioAssetPicker>`) probes `<audio preload="metadata">` for
duration but does no signal analysis.

## Approach (recommended option (b) from `stream/update_19.md`)

Browser-side `AudioContext.decodeAudioData` in a Web Worker.
Already-in-memory file (the user just picked it for upload) →
decode to PCM → downsample channel 0 to **140 bins** with
mean-of-abs values → normalise to `[0..1]` → ship through
`onChange({ ..., peaks })`. Server stores in `peaks_json jsonb`.

**Why mean-abs not RMS for v1**: cheaper (no sqrt per sample), and
the bars are decorative not analytical. RMS is a one-line swap if
the v1 looks too "flat". The user said "whatever the most
efficient form is to begin with, I'll let you know how it looks."

**Why a worker, not the main thread**: 4-min 320kbps MP3 is ~9MB
of raw PCM at 44.1kHz mono after decode. Iterating that on the
main thread blocks scrolling / drawer animation. Worker keeps the
UI responsive; the user already lives with a "Probing…" → "Signing…"
→ "Uploading…" status label, so an inline "Analysing…" step is
natural.

**Why 140 bins**: matches the existing `<Waveform barCount={140}>`
default. Storage cost is ~140 × 4-char floats in JSON ≈ 600 bytes —
negligible vs the audio file. `jsonb` chosen over `bytea` for
readability (pg_dump diffs make sense; no encoding overhead in
queries.ts).

## File-by-file plan

### 1. Schema + migration

**Modify** `packages/modules/src/stream/schema.ts` —

```ts
peaksJson: jsonb('peaks_json').$type<number[]>(),
```

(nullable; sits next to `durationSec` in `streamTracks`.)

Generate via `pnpm -F @modules-fm/db db:generate` → new file
`packages/db/drizzle/0008_*.sql` adds the column. Apply via
`pnpm -F @modules-fm/db db:migrate`.

### 2. Server — orpc + queries + types

**Modify** `packages/modules/src/stream/server/orpc.ts` —

```ts
const peaksSchema = z.array(z.number().min(0).max(1)).length(140);

const trackCreateInput = z.object({
  // …existing…
  peaks: peaksSchema.optional(),  // null when worker fails / legacy
});
const trackUpdateInput = trackCreateInput.partial().extend({
  id: z.string().uuid(),
});
```

Persist `peaksJson: input.peaks ?? null` in both handlers.

**Modify** `packages/modules/src/stream/server/types.ts` —
`TrackRow.peaks: number[] | null`.

**Modify** `packages/modules/src/stream/server/queries.ts` —
all five `select({ track: streamTracks, ... })` already pull every
column via `streamTracks` ref, so adding the schema column is
enough; we just need to surface `peaksJson` → `peaks` in the
`buildTrackRows` output and `loadAllTracks` inline build.

### 3. Track type + mapper

**Modify** `packages/ui/src/audio/html-audio.ts` —
`Track.peaks?: number[]`. Already has `[key: string]: unknown`
catch-all but typing it explicitly removes a cast at the consumer
side.

**Modify** `packages/modules/src/stream/client/track-mapper.ts` —
pass `peaks: row.peaks ?? undefined` into the `Track` payload.

### 4. Worker

**New** `packages/ui/src/audio/peak-extractor.worker.ts` —

```ts
self.onmessage = async (e: MessageEvent<{ file: File; bins: number }>) => {
  try {
    const { file, bins } = e.data;
    const buf = await file.arrayBuffer();
    const ctx = new OfflineAudioContext({
      length: 1,
      numberOfChannels: 1,
      sampleRate: 44100,
    });
    const decoded = await ctx.decodeAudioData(buf);
    const peaks = downsample(decoded.getChannelData(0), bins);
    self.postMessage({ ok: true, peaks });
  } catch (err) {
    self.postMessage({ ok: false, error: String(err) });
  }
};

function downsample(channel: Float32Array, bins: number): number[] {
  const samplesPerBin = Math.floor(channel.length / bins);
  const out = new Array<number>(bins);
  let max = 0;
  for (let i = 0; i < bins; i++) {
    const start = i * samplesPerBin;
    const end = i === bins - 1 ? channel.length : start + samplesPerBin;
    let sum = 0;
    for (let j = start; j < end; j++) sum += Math.abs(channel[j] ?? 0);
    const mean = sum / Math.max(1, end - start);
    out[i] = mean;
    if (mean > max) max = mean;
  }
  if (max > 0) for (let i = 0; i < bins; i++) out[i] /= max;
  return out;
}
```

Channel 0 only (mono mix) — no need to average L+R for v1; the
silhouette is essentially identical and channel-mixing adds an
allocation per bin.

### 5. Picker integration

**Modify** `packages/ui/src/components/audio/audio-asset-picker.tsx` —

- `Selection` type gains `peaks: number[] | null`.
- After `probeAudioDuration`, `setProgressLabel('Analysing…')` and
  fire the worker. Wait for both before returning.
- Run worker via
  `new Worker(new URL('../../audio/peak-extractor.worker.ts', import.meta.url), { type: 'module' })`.
  Soft-fail: if worker rejects (truncated file, decode error),
  `peaks = null` and the selection still resolves — the row stores
  null, falls through to LCG at render time. dbgTrace the failure
  for diagnosis.

### 6. Dashboard editor wiring

**Modify** `packages/modules/src/stream/dashboard/TrackEditorDialog.tsx` —

`AudioSelection` type extended with `peaks`. Form value passes
`peaks: values.audio?.peaks ?? undefined` into `trackCreate` /
`trackUpdate`.

### 7. UI consumer

**Modify** `packages/ui/src/components/audio/waveform.tsx` —

```ts
type WaveformProps = {
  peaks?: number[]; // ← new; preferred over seed when present
  // …existing seed / barCount / etc.
};

const bars = peaks && peaks.length > 0 ? peaks : useBars(barCount, seed);
```

(Hook ordering: keep `useBars` always called and choose at render
time, or factor the LCG into a non-hook function. I'll choose the
function form to avoid a "conditional hook" warning.)

**Modify** call sites:
- `mini-player.tsx`
- `now-playing-sheet.tsx`
- `TrackDetailClient.tsx`

Pass `peaks={track.peaks}` alongside the existing `seed`. Both
props live together; consumer logic prefers `peaks` over `seed` so
the LCG path is the legacy fallback only.

## Sign-off gates

- New upload (mp3 / m4a / wav) → bar shape visibly tracks the
  song dynamics. Verified by uploading a track with a quiet intro
  and checking the bars rise into the chorus.
- Legacy tracks (`peaksJson IS NULL`) render via LCG fallback —
  visually identical to today.
- Worker time on a typical 4-min mp3 is <2s on the user's phone via
  the existing tunnel. dbgTrace logs the elapsed ms.
- `pnpm -w build` green.

## Risks / open questions

- **Turbopack worker bundling.** Next 15 + Turbopack supports
  `new Worker(new URL(...), import.meta.url)` per Next 15.4 release
  notes. If the build trips on it, fallback is to ship the worker
  as a static file in `apps/web/public/` and `new Worker('/peak-extractor.js')`.
  Verify on first build.
- **`OfflineAudioContext` quirks.** Some Safari versions historically
  needed callback-style `decodeAudioData`; the promise form is
  fine in Safari 14.1+ (2021). Sample-rate validation: 44100 is
  always accepted. We never actually render audio through the
  context; we only use it as a decoder host.
- **Backfill skipped intentionally.** Legacy tracks render via LCG.
  A one-shot script could be added later (`packages/modules/scripts/backfill-stream-peaks.ts`)
  but blocks nothing here.
- **Server-side validation strictness.** `z.array(...).length(140)`
  is exact-length. If a future client picks a different bin count,
  the schema needs widening. Acceptable for v1.

## Branching

- Branch `stream-waveforms/real-peaks` off `stream/e5-mobile-ui-1`
  (the local tip above PR #90's `stream/e5-mobile-ui`). Sibling to
  `media-session/native-controls`, not stacked on it (independent
  files).
- PR base = `stream/e5-mobile-ui` (#90). Same kickoff-said-main-but-
  it's-not-on-main fix as media-session.

## Out of scope

- Server-side ffmpeg / `audiowaveform` (option (a) — heavier
  infra, not needed for v1).
- Lazy-on-first-fetch caching (option (c) — moves cost to the
  listener, not what we want).
- Backfill script (deferred; legacy LCG fallback is sufficient).
- Multi-channel-aware peak extraction (channel 0 only for v1).
- RMS instead of mean-abs (one-line swap if mean-abs looks bad).

## State

planned — kickoff. No code yet.
