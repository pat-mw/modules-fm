"use client";

import { type ReactNode } from "react";
import { cn } from "../../lib/utils";

type StreamChromeBarProps = {
  /** Left-aligned content (icons, back button). */
  left?: ReactNode;
  /** Centred content (typically Tabs). Auto-positioned absolutely. */
  center?: ReactNode;
  /** Right-aligned content (Share, panel toggle). */
  right?: ReactNode;
  height?: number;
  className?: string;
};

/**
 * Top chrome strip used by `<StreamWindow chrome={...}>`. Three slots:
 * left / center (absolute) / right. Uses the `.ms-chrome` class for the
 * blurred dark backdrop + bottom border that anchors it to the window.
 */
export function StreamChromeBar({
  left,
  center,
  right,
  height = 48,
  className,
}: StreamChromeBarProps) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-between px-4 ms-chrome bg-card/85 border-b",
        className,
      )}
      style={{ height }}
    >
      <div className="flex items-center gap-1 text-muted-foreground">{left}</div>
      {center ? (
        <div className="hidden sm:block absolute left-1/2 -translate-x-1/2">
          {center}
        </div>
      ) : null}
      <div className="flex items-center gap-1.5">{right}</div>
    </div>
  );
}
