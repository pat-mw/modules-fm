"use client";

import { useMemo, useRef, type MouseEvent } from "react";
import { cn } from "../../lib/utils";

type WaveformProps = {
  /** 0..1 played fraction */
  progress?: number;
  /** Number of bars to render */
  barCount?: number;
  /** Accent colour for the playhead glow */
  accent?: string;
  /** Bar grid height in px */
  height?: number;
  /** Seed for deterministic LCG fallback bars — pass track id hash */
  seed?: number;
  /**
   * Real peaks (140 floats in `[0..1]`) extracted at upload time by
   * the peak-extractor Web Worker. When present, takes precedence
   * over `seed` — the bars become a true silhouette of the audio.
   * `undefined` for legacy tracks (no peaks_json) and decode
   * failures → falls back to the LCG path so the visual is never
   * blank.
   *
   * If the array length differs from `barCount`, the input is
   * resampled with nearest-neighbour to fit. Worker emits 140 by
   * default which matches `barCount`'s default; the resample is
   * defensive only.
   */
  peaks?: number[];
  /** Click-anywhere-to-seek. Receives 0..1 fraction. */
  onSeek?: (fraction: number) => void;
  className?: string;
};

/**
 * Deterministic-per-seed LCG bars with a sine envelope. Pre-peaks
 * fallback — drives the silhouette for tracks uploaded before the
 * peak-extractor worker landed, plus any future tracks whose
 * decode fails at upload.
 */
function generateLcgBars(count: number, seed: number): number[] {
  const out: number[] = [];
  let s = seed * 9301 + 49297;
  for (let i = 0; i < count; i++) {
    s = (s * 9301 + 49297) % 233280;
    const r = s / 233280;
    const env = 0.35 + 0.55 * Math.sin((i / count) * Math.PI);
    const jitter = 0.35 + r * 0.65;
    out.push(Math.max(0.08, env * jitter));
  }
  return out;
}

/**
 * Map a real-peaks array onto `barCount` bars. Identity when the
 * lengths match (the common case — worker emits 140, default
 * barCount is 140). Otherwise nearest-neighbour resample.
 *
 * `Math.max(0.04, ...)` floors very-quiet bins to a hairline so
 * silent intros / outros don't disappear visually.
 */
function fitPeaksToBars(peaks: number[], barCount: number): number[] {
  if (peaks.length === barCount) {
    return peaks.map((v) => Math.max(0.04, v));
  }
  const out = new Array<number>(barCount);
  const ratio = peaks.length / barCount;
  for (let i = 0; i < barCount; i++) {
    const sampled = peaks[Math.floor(i * ratio)] ?? 0;
    out[i] = Math.max(0.04, sampled);
  }
  return out;
}

/**
 * Bar-grid waveform with played/pending split + accent-coloured playhead.
 * Click anywhere on the strip to seek.
 *
 * Pure presentation — wire `progress` + `onSeek` from `useAudioStore` at the
 * call site for live behaviour, or pass static values for previews.
 */
export function Waveform({
  progress = 0,
  barCount = 140,
  accent = "#22d3a3",
  height = 48,
  seed = 1,
  peaks,
  onSeek,
  className,
}: WaveformProps) {
  // Real peaks take precedence — they're a true silhouette of the
  // audio. Fall back to the deterministic LCG for legacy tracks +
  // decode failures so the bar grid is never blank.
  const bars = useMemo(
    () =>
      peaks && peaks.length > 0
        ? fitPeaksToBars(peaks, barCount)
        : generateLcgBars(barCount, seed),
    [peaks, barCount, seed],
  );
  const ref = useRef<HTMLDivElement>(null);
  const handle = (e: MouseEvent<HTMLDivElement>) => {
    if (!onSeek || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const fraction = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(fraction);
  };
  const clamped = Math.max(0, Math.min(1, progress));
  return (
    <div
      ref={ref}
      onClick={handle}
      className={cn(
        "relative flex items-center gap-[2px] w-full select-none",
        onSeek ? "cursor-pointer" : undefined,
        className,
      )}
      style={{ height }}
    >
      {bars.map((v, i) => {
        const played = i / barCount <= clamped;
        // Played/pending colours derive from the active theme's
        // foreground via inline color-mix so the bars adapt to light
        // or dark tenants. (We can't centralise this through a
        // `--ms-wave-*` token at `:root` — `var(--foreground)` would
        // bake against root defaults and inherit baked into `.dark`.)
        return (
          <div
            key={i}
            className="flex-1 rounded-full"
            style={{
              height: `${v * 100}%`,
              background: played
                ? "color-mix(in oklab, var(--foreground) 72%, transparent)"
                : "color-mix(in oklab, var(--foreground) 18%, transparent)",
              minWidth: 1,
            }}
          />
        );
      })}
      <div
        className="absolute top-0 bottom-0 w-[2px] rounded-full pointer-events-none"
        style={{
          left: `calc(${clamped * 100}% - 1px)`,
          background: accent,
          boxShadow: `0 0 8px ${accent}`,
        }}
      />
    </div>
  );
}
