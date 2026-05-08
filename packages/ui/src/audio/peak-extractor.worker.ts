/// <reference lib="webworker" />
/**
 * Peak-extractor Web Worker.
 *
 * Runs `OfflineAudioContext.decodeAudioData` on the upload File and
 * downsamples channel 0 to N normalised bins ([0..1]) for the real
 * `<Waveform>` silhouette. Off the main thread because decoding +
 * iterating PCM for a 4-min mp3 is enough to stutter the picker
 * drawer's animation on mid-range Android.
 *
 * Message contract:
 *   in:  { file: File; bins: number }
 *   out: { ok: true;  peaks: number[] }
 *      | { ok: false; error: string }
 *
 * Soft-fails (decode error, truncated file, unsupported codec) are
 * reported via `{ ok: false }` — the picker drops `peaks` from its
 * onChange payload and the row stores null. `<Waveform>` renders
 * the LCG fallback in that case.
 *
 * Channel 0 only (mono mix) — averaging L+R is barely visible at
 * 140 bins and adds an allocation per frame.
 */

type InMessage = { file: File; bins: number };
type OutMessage =
  | { ok: true; peaks: number[] }
  | { ok: false; error: string };

const ctx: DedicatedWorkerGlobalScope = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = async (e: MessageEvent<InMessage>) => {
  try {
    const { file, bins } = e.data;
    if (!file || typeof file.arrayBuffer !== 'function') {
      throw new Error('peak-extractor: input is not a File');
    }
    if (!Number.isInteger(bins) || bins <= 0 || bins > 4096) {
      throw new Error(`peak-extractor: invalid bin count ${bins}`);
    }

    const buf = await file.arrayBuffer();

    // OfflineAudioContext is available in DedicatedWorkerGlobalScope
    // in modern Chromium / Safari / Firefox. Length / numberOfChannels
    // / sampleRate are required but irrelevant — we never render, we
    // only use it to host `decodeAudioData`. Sample rate 44100 is
    // universally accepted.
    const offline = new OfflineAudioContext({
      length: 1,
      numberOfChannels: 1,
      sampleRate: 44100,
    });

    const decoded = await offline.decodeAudioData(buf);
    const channel = decoded.getChannelData(0);
    const peaks = downsample(channel, bins);

    const reply: OutMessage = { ok: true, peaks };
    ctx.postMessage(reply);
  } catch (err) {
    const reply: OutMessage = {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
    ctx.postMessage(reply);
  }
};

/**
 * Downsample a Float32 PCM channel to `bins` bins using mean-of-abs
 * values per bucket, then normalise to [0..1] against the loudest
 * bin. Mean-abs picked over RMS for v1: cheaper (no sqrt per
 * sample) and visually equivalent for the bar-grid rendering.
 */
function downsample(channel: Float32Array, bins: number): number[] {
  const samplesPerBin = Math.floor(channel.length / bins);
  const out = new Array<number>(bins);
  let max = 0;
  for (let i = 0; i < bins; i++) {
    const start = i * samplesPerBin;
    // Last bin absorbs the integer-division remainder.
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
