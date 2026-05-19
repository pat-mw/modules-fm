"use client";

import { type ReactNode } from "react";
import { cn } from "../../lib/utils";
import { hexToRgb } from "../../lib/hex";

type StreamWindowProps = {
  /** Per-album accent (hex). Drives the cover-tinted gradient + glow
   *  ONLY when `accentTint` is true. */
  accent?: string;
  /**
   * Tenant-level opt-in to the cover-tinted accent gradient + radial
   * glow. When `false` (default), the window paints with the plain
   * `--background` token — fully theme-driven, no per-album tint.
   * Read from the stream module's settings.
   */
  accentTint?: boolean;
  /** Override the default cover-tinted gradient. */
  background?: string;
  /** Override the default radial-gradient glow. */
  glow?: string;
  /** Top chrome bar — fixed in place above the scrollable content. */
  chrome?: ReactNode;
  /** Bottom strip (mini-player) — fixed in place below the scrollable content. */
  footer?: ReactNode;
  /** Scrollable content. */
  children: ReactNode;
  className?: string;
};

/**
 * The designed surface every music route lives inside. Provides:
 * - Full-viewport-height frame with `chrome` and `footer` PINNED
 *   above and below the scrollable middle (they don't move when the
 *   visitor scrolls the track list).
 * - Optional cover-tinted gradient + glow when the tenant opts in via
 *   `accentTint`. Otherwise plain `var(--background)` so the surface
 *   follows the tenant theme uniformly.
 * - Rounded `.ms-window` chrome (18px) on `md+` viewports; full-bleed
 *   on mobile so the experience feels app-like on a phone.
 *
 * Renders edge-to-edge: do NOT wrap it in `mx-auto max-w-*`. The
 * window IS the page on music routes.
 */
export function StreamWindow({
  accent = "#22d3a3",
  accentTint = false,
  background,
  glow,
  chrome,
  footer,
  children,
  className,
}: StreamWindowProps) {
  const rgb = hexToRgb(accent);
  // When `accentTint` is on we paint the reference's cover-tinted look
  // OVER the tenant background token — so it still adapts to the tenant
  // theme but with the album's accent washing the top-left.
  // When off, the window inherits the tenant theme uniformly.
  // shadcn (new-york) tokens are oklch values, not HSL triples — use
  // `var(--background)` directly. Wrapping in `hsl(...)` would yield
  // `hsl(oklch(...))` which browsers reject as invalid colour syntax.
  const bg =
    background ??
    (accentTint
      ? `linear-gradient(165deg, rgba(${rgb},0.18) 0%, transparent 55%), var(--background)`
      : `var(--background)`);
  const glowBg =
    glow ??
    `radial-gradient(circle at 75% 25%, rgba(${rgb},0.45), transparent 55%)`;

  return (
    <div
      className={cn(
        "ms-window z-0",
        // Mobile: no rounded corners (full-bleed). Desktop: keep the
        // .ms-window 18px radius from styles.css.
        "md:rounded-[var(--ms-window-radius)] rounded-none",
        // Bordered card on md+; flush against viewport on mobile.
        "md:border md:border-border/40",
        className,
      )}
      // Position via inline style: the .ms-window CSS class sets
      // `position: relative` which beats any Tailwind `.fixed` due to
      // declaration order. Inline style has higher specificity and pins
      // the window to the viewport edges, so chrome (top) and footer
      // (bottom) stay put while the middle scrolls.
      style={{
        background: bg,
        position: "fixed",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
      }}
      data-stream-window
    >
      {accentTint ? (
        <div className="ms-glow" style={{ background: glowBg }} />
      ) : null}
      {chrome ? (
        <div className="relative shrink-0 z-10">{chrome}</div>
      ) : null}
      <div className="relative flex-1 overflow-y-auto overflow-x-hidden scroll-area">
        {children}
      </div>
      {footer ? (
        <div className="relative shrink-0 z-10">{footer}</div>
      ) : null}
    </div>
  );
}
