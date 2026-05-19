/**
 * Pure peak-extraction math, shared between the browser-side
 * peak-extractor Web Worker (`peak-extractor.worker.ts`) and the
 * Node-side one-shot backfill script
 * (`packages/modules/scripts/backfill-stream-peaks.ts`).
 *
 * Kept in a separate file so the algorithm has one home — change
 * mean-abs → RMS or 140 → 256 bins here once and both call sites
 * pick it up.
 *
 * No DOM / no Worker / no Node imports — runs anywhere a
 * `Float32Array` exists.
 */

/**
 * Downsample a Float32 PCM channel to `bins` bins using
 * mean-of-absolute-values per bucket, then normalise to `[0..1]`
 * against the loudest bin. Mean-abs picked over RMS for v1:
 * cheaper (no sqrt per sample) and visually equivalent for the
 * `<Waveform>` bar grid.
 *
 * The last bin absorbs any integer-division remainder so the
 * tail of the audio isn't truncated.
 */
export function downsamplePeaksMeanAbs(
  channel: Float32Array,
  bins: number,
): number[] {
  if (bins <= 0) return [];
  const samplesPerBin = Math.floor(channel.length / bins);
  const out = new Array<number>(bins);
  let max = 0;
  for (let i = 0; i < bins; i++) {
    const start = i * samplesPerBin;
    const end = i === bins - 1 ? channel.length : start + samplesPerBin;
    let sum = 0;
    for (let j = start; j < end; j++) {
      const v = channel[j] ?? 0;
      sum += v < 0 ? -v : v;
    }
    const span = end - start;
    const mean = span > 0 ? sum / span : 0;
    out[i] = mean;
    if (mean > max) {
      max = mean;
    }
  }
  if (max > 0) {
    for (let i = 0; i < bins; i++) {
      out[i] = out[i]! / max;
    }
  }
  return out;
}
