"use client";

import { type CSSProperties } from "react";
import { cn } from "../../lib/utils";
import { hexToRgb } from "../../lib/hex";

type ArtworkProps = {
  src?: string | null;
  label?: string;
  accent?: string;
  size?: number | string;
  radius?: number;
  shadow?: boolean;
  className?: string;
  style?: CSSProperties;
};

/**
 * Cover-image surface. Falls through to ArtworkPlaceholder when src is empty.
 * `size` accepts a number (pixels) for fixed dims; omitted → fill parent
 * with 1:1 aspect ratio.
 */
export function Artwork({
  src,
  label,
  accent = "#888",
  size,
  radius = 12,
  shadow = true,
  className,
  style,
}: ArtworkProps) {
  const dim: CSSProperties =
    typeof size === "number"
      ? { width: size, height: size }
      : typeof size === "string"
        ? { width: size, height: size }
        : { width: "100%", aspectRatio: "1 / 1" };

  if (!src) {
    return (
      <ArtworkPlaceholder
        label={label}
        accent={accent}
        radius={radius}
        shadow={shadow}
        className={className}
        style={{ ...dim, ...style }}
      />
    );
  }
  return (
    <div
      className={cn("overflow-hidden flex-shrink-0 bg-card", className)}
      style={{
        ...dim,
        borderRadius: radius,
        backgroundImage: `url("${src}")`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        boxShadow: shadow ? "var(--ms-artwork-shadow)" : undefined,
        ...style,
      }}
    />
  );
}

type ArtworkPlaceholderProps = {
  label?: string;
  accent?: string;
  radius?: number;
  shadow?: boolean;
  className?: string;
  style?: CSSProperties;
};

export function ArtworkPlaceholder({
  label = "",
  accent = "#888",
  radius = 12,
  shadow = true,
  className,
  style,
}: ArtworkPlaceholderProps) {
  const rgb = hexToRgb(accent);
  return (
    <div
      className={cn(
        "relative overflow-hidden flex-shrink-0 flex items-end justify-start p-3",
        className,
      )}
      style={{
        borderRadius: radius,
        background: `linear-gradient(135deg, rgba(${rgb},0.35), rgba(${rgb},0.10) 60%, rgba(0,0,0,0.4))`,
        boxShadow: shadow ? "var(--ms-artwork-shadow)" : undefined,
        ...style,
      }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `radial-gradient(circle at 30% 25%, rgba(${rgb},0.5), transparent 60%)`,
        }}
      />
      <span className="relative ms-mono-caps text-[10px] text-foreground/70">
        {label}
      </span>
    </div>
  );
}
