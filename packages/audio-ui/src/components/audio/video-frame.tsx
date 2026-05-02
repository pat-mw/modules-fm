"use client";

import { Maximize2, Pause, Play } from "lucide-react";
import { cn } from "../../lib/utils";
import { hexToRgb } from "../../lib/hex";

type VideoFrameProps = {
  /** Poster image URL — shown until play. Falls back to dark gradient. */
  poster?: string | null;
  accent?: string;
  /** Eyebrow label baked into the chrome (e.g. "PULSE — DEMO ARTIST"). */
  label?: string;
  /** Director credit shown in chrome. */
  director?: string;
  /** Optional duration string ("3:42"). */
  duration?: string;
  playing: boolean;
  onTogglePlay: () => void;
  onExpand?: () => void;
  fullBleed?: boolean;
  showChrome?: boolean;
  borderRadius?: number;
  className?: string;
};

/**
 * 16:9 video surface with REC chrome, expand button, centred play FAB.
 * Pure presentation — `playing` reflects the engine; the actual <video>
 * element is wired in slice G.
 */
export function VideoFrame({
  poster,
  accent = "#22d3a3",
  label,
  director,
  duration,
  playing,
  onTogglePlay,
  onExpand,
  fullBleed = false,
  showChrome = true,
  borderRadius = 18,
  className,
}: VideoFrameProps) {
  const rgb = hexToRgb(accent);
  return (
    <div
      className={cn("relative overflow-hidden group", className)}
      style={{
        width: "100%",
        height: "100%",
        borderRadius: fullBleed ? 0 : borderRadius,
        background: poster ? undefined : "#000",
        backgroundImage: poster ? `url("${poster}")` : undefined,
        backgroundSize: "cover",
        backgroundPosition: "center",
        boxShadow: fullBleed
          ? undefined
          : "0 24px 60px -16px rgba(0,0,0,0.7), inset 0 0 0 1px hsl(var(--border))",
      }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.65) 100%)",
        }}
      />
      <div
        className="absolute inset-0 pointer-events-none mix-blend-screen opacity-50"
        style={{
          background: `radial-gradient(circle at 28% 32%, rgba(${rgb},0.30), transparent 55%)`,
        }}
      />
      {showChrome ? (
        <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-5 pt-4 pointer-events-none">
          <div className="flex items-center gap-2 text-[10.5px] tracking-[0.18em] uppercase text-foreground/85 font-mono">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: accent, boxShadow: `0 0 8px ${accent}` }}
            />
            Music video
            {director ? (
              <>
                <span className="text-foreground/35">·</span>
                <span className="text-foreground/55 normal-case tracking-normal font-sans">
                  dir. {director}
                </span>
              </>
            ) : null}
          </div>
          {onExpand ? (
            <button
              type="button"
              onClick={onExpand}
              className="pointer-events-auto h-7 w-7 rounded-md bg-black/40 backdrop-blur-sm border border-border text-foreground/80 hover:text-foreground flex items-center justify-center"
              aria-label="Expand"
            >
              <Maximize2 className="size-3" />
            </button>
          ) : null}
        </div>
      ) : null}
      <button
        type="button"
        onClick={onTogglePlay}
        className="absolute inset-0 flex items-center justify-center"
        aria-label={playing ? "Pause video" : "Play video"}
      >
        <div
          className="h-20 w-20 rounded-full bg-primary text-primary-foreground flex items-center justify-center transition-transform group-hover:scale-105"
          style={{
            boxShadow: `0 20px 50px rgba(0,0,0,0.5), 0 0 0 8px rgba(${rgb},0.18)`,
          }}
        >
          {playing ? <Pause className="size-7" /> : <Play className="size-6" />}
        </div>
      </button>
      {showChrome ? (
        <div className="absolute bottom-0 left-0 right-0 px-5 pb-4 flex items-end justify-between pointer-events-none">
          {label ? (
            <div className="text-[11px] tracking-[0.16em] uppercase text-foreground/55 font-mono">
              {label}
            </div>
          ) : null}
          {duration ? (
            <div className="text-[11px] tabular-nums text-foreground/65 font-mono bg-black/40 px-2 py-0.5 rounded">
              {duration}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
