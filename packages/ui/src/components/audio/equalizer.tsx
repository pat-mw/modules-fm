"use client";

import { cn } from "../../lib/utils";

type EqualizerProps = {
  accent?: string;
  size?: number;
  className?: string;
};

/**
 * Three-bar animated indicator for "now playing" track.
 * Decorative — keys off the `eq` keyframe in audio-ui/styles.css.
 */
export function Equalizer({
  accent = "var(--foreground)",
  size = 12,
  className,
}: EqualizerProps) {
  return (
    <div className={cn("flex items-end gap-[2px]", className)} style={{ height: size }}>
      <span
        className="w-[2px] rounded-sm animate-[eq_0.9s_ease-in-out_infinite]"
        style={{ background: accent, height: "70%" }}
      />
      <span
        className="w-[2px] rounded-sm animate-[eq_0.9s_ease-in-out_infinite_0.2s]"
        style={{ background: accent, height: "100%" }}
      />
      <span
        className="w-[2px] rounded-sm animate-[eq_0.9s_ease-in-out_infinite_0.4s]"
        style={{ background: accent, height: "50%" }}
      />
    </div>
  );
}
