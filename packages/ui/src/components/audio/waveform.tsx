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
  /** Seed for deterministic bar heights — pass track id hash */
  seed?: number;
  /** Click-anywhere-to-seek. Receives 0..1 fraction. */
  onSeek?: (fraction: number) => void;
  className?: string;
};

function useBars(count: number, seed: number) {
  return useMemo(() => {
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
  }, [count, seed]);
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
  onSeek,
  className,
}: WaveformProps) {
  const bars = useBars(barCount, seed);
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
