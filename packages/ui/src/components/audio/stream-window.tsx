"use client";

import { type ReactNode } from "react";
import { cn } from "../../lib/utils";
import { hexToRgb } from "../../lib/hex";

type StreamWindowProps = {
  /** Per-album accent (hex). Drives the cover-tinted gradient + glow. */
  accent?: string;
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
 * - Cover-tinted dark gradient driven by `accent` + a top-right radial
 *   `glow` overlay.
 * - Rounded `.ms-window` chrome (18px) on `md+` viewports; full-bleed
 *   on mobile so the experience feels app-like on a phone.
 *
 * Renders edge-to-edge: do NOT wrap it in `mx-auto max-w-*`. The
 * window IS the page on music routes.
 */
export function StreamWindow({
  accent = "#22d3a3",
  background,
  glow,
  chrome,
  footer,
  children,
  className,
}: StreamWindowProps) {
  const rgb = hexToRgb(accent);
  const bg =
    background ??
    `linear-gradient(165deg, rgba(${rgb},0.10) 0%, #0a0a0c 45%, #060607 100%)`;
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
      // position via inline style: the .ms-window CSS class sets
      // `position: relative` which beats any Tailwind `.fixed` due to
      // declaration order. Inline style has higher specificity and
      // pins the window to the viewport edges, so the chrome (top)
      // and footer (bottom) stay put while the middle scrolls.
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
      <div className="ms-glow" style={{ background: glowBg }} />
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
