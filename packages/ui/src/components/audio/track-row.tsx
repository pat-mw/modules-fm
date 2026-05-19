"use client";

import { MessageSquare, MoreHorizontal } from "lucide-react";
import { cn } from "../../lib/utils";
import { Equalizer } from "./equalizer";

type TrackRowProps = {
  idx: number;
  title: string;
  duration: string;
  /** True when this row is the currently-loaded track. */
  active?: boolean;
  /** True when active AND the engine is playing — toggles index → equalizer. */
  playing?: boolean;
  /** Per-album accent (hex). Used for the active equalizer + index colour. */
  accent?: string;
  /** Optional: small "Comment" pill on the row. */
  hasComment?: boolean;
  /** Optional: comment count chip + version chip in the meta column. */
  comments?: number;
  versions?: number;
  onClick?: () => void;
  className?: string;
};

/**
 * Dense row used on the album-detail page. Layout columns:
 *   idx | title | comment-pill | meta-chips | duration | more
 *
 * Active+playing swaps the idx for an animated <Equalizer />.
 */
export function TrackRow({
  idx,
  title,
  duration,
  active = false,
  playing = false,
  accent = "#22d3a3",
  hasComment,
  comments,
  versions,
  onClick,
  className,
}: TrackRowProps) {
  const showMeta = comments != null || versions != null;
  return (
    <div
      onClick={onClick}
      className={cn(
        "group grid items-center gap-3 px-3 h-11 rounded-lg transition-colors",
        onClick ? "cursor-pointer" : undefined,
        active ? "bg-accent/10" : "hover:bg-accent/5",
        className,
      )}
      style={{
        gridTemplateColumns: showMeta
          ? "28px 1fr auto auto 44px 28px"
          : "28px 1fr auto 44px 28px",
      }}
    >
      <div
        className={cn(
          "text-[12.5px] tabular-nums flex items-center justify-center",
          active ? undefined : "text-muted-foreground/70",
        )}
        style={active ? { color: accent } : undefined}
      >
        {active && playing ? <Equalizer accent={accent} /> : idx}
      </div>
      <div
        className={cn(
          "text-[13.5px] truncate",
          active ? "text-foreground" : "text-foreground/85",
        )}
      >
        {title}
      </div>
      <div className="flex items-center gap-1">
        {hasComment ? (
          <div className="h-[22px] px-2.5 rounded-full bg-accent/10 text-foreground/70 text-[11px] flex items-center gap-1">
            <MessageSquare className="size-3" /> Comment
          </div>
        ) : null}
      </div>
      {showMeta ? (
        <div className="flex items-center gap-3 text-[11.5px] text-muted-foreground/75 tabular-nums">
          {comments != null ? (
            <div className="flex items-center gap-1">
              <MessageSquare className="size-3" />
              {comments}
            </div>
          ) : null}
          {versions != null ? (
            <div className="flex items-center gap-1">
              <span className="font-mono">v{versions}</span>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="text-[12px] text-muted-foreground/85 tabular-nums text-right">
        {duration}
      </div>
      <button
        type="button"
        className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground transition-opacity h-7 w-7 flex items-center justify-center rounded-md hover:bg-accent/10"
        aria-label="Track actions"
        onClick={(e) => e.stopPropagation()}
      >
        <MoreHorizontal className="size-3.5" />
      </button>
    </div>
  );
}
