"use client";

import { Button } from "../button";
import { Separator } from "../separator";
import {
  ChevronRight,
  Download,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Shuffle,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { Artwork } from "./artwork";

type AlbumHeaderProps = {
  album: string;
  artist: string;
  cover?: string | null;
  /** Per-album accent (hex). */
  accent?: string;
  /** Eyebrow above the title (e.g. "ALBUM COVER"). */
  label?: string;
  /** Track count + total duration shown in the eyebrow. */
  trackCount?: number;
  totalDuration?: string;
  /** True when the engine is playing this album. */
  playing?: boolean;
  /** Toggle play handler. */
  onTogglePlay?: () => void;
  /** Optional shuffle handler. Hides Shuffle button when undefined. */
  onShuffle?: () => void;
  description?: string | null;
  /** Visual size — controls cover edge + title font size. */
  size?: "sm" | "md" | "lg";
  className?: string;
};

const SIZES: Record<NonNullable<AlbumHeaderProps["size"]>, { c: number; t: string }> = {
  sm: { c: 110, t: "26px" },
  md: { c: 150, t: "38px" },
  lg: { c: 220, t: "56px" },
};

/**
 * Hero block for the album-detail route. Cover + meta + Play/Shuffle/+/Download/More.
 */
export function AlbumHeader({
  album,
  artist,
  cover,
  accent = "#22d3a3",
  label,
  trackCount,
  totalDuration,
  playing = false,
  onTogglePlay,
  onShuffle,
  description,
  size = "md",
  className,
}: AlbumHeaderProps) {
  const { c, t } = SIZES[size];
  // Mobile cover is smaller (180×180 max) and stacks above text;
  // desktop uses the size-driven cover size and lays out side-by-side.
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-5 md:flex-row md:items-start md:gap-6",
        className,
      )}
    >
      <Artwork
        src={cover}
        label={label}
        accent={accent}
        size={c}
        radius={14}
        className="w-[180px] md:w-auto"
      />
      <div className="flex-1 pt-1 md:pt-2 min-w-0 w-full">
        {(trackCount != null || totalDuration) && (
          <div className="text-[10.5px] tracking-[0.12em] uppercase text-muted-foreground/85 mb-2 flex items-center gap-2">
            {trackCount != null ? <span>{trackCount} tracks</span> : null}
            {trackCount != null && totalDuration ? (
              <span className="text-foreground/25">·</span>
            ) : null}
            {totalDuration ? <span>{totalDuration}</span> : null}
          </div>
        )}
        <h1
          className="font-semibold leading-[1.05] tracking-[-0.02em] mb-1 text-foreground"
          style={{ fontSize: `clamp(28px, 8vw, ${t})` }}
        >
          {album}
        </h1>
        <div className="flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground/80 cursor-pointer w-fit">
          {artist} <ChevronRight className="size-3" />
        </div>
        {description?.trim() ? (
          <p
            className="text-[13.5px] leading-[1.55] text-foreground/60 mt-3 max-w-[560px] whitespace-pre-wrap"
            style={{ textWrap: "pretty" }}
          >
            {description}
          </p>
        ) : null}
        {/* Pill-shaped action row matching the reference: Play (solid),
            Shuffle (outline), then circular icon buttons. */}
        <div className="flex items-center gap-2 mt-5 flex-wrap">
          <Button
            onClick={onTogglePlay}
            className="rounded-full h-10 px-5 gap-2"
          >
            {playing ? <Pause className="size-3.5" /> : <Play className="size-3" />}
            {playing ? "Pause" : "Play"}
          </Button>
          {onShuffle ? (
            <Button
              variant="secondary"
              onClick={onShuffle}
              className="rounded-full h-10 px-5 gap-2 bg-card/30 border border-border/60"
            >
              <Shuffle className="size-3" /> Shuffle
            </Button>
          ) : null}
          <Separator orientation="vertical" className="h-6 mx-1" />
          <button
            type="button"
            aria-label="Add to library"
            className="size-10 rounded-full border border-border/60 bg-card/30 hover:bg-accent/15 text-foreground/80 flex items-center justify-center"
          >
            <Plus className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Download"
            className="size-10 rounded-full border border-border/60 bg-card/30 hover:bg-accent/15 text-foreground/80 flex items-center justify-center"
          >
            <Download className="size-4" />
          </button>
          <button
            type="button"
            aria-label="More"
            className="size-10 rounded-full border border-border/60 bg-card/30 hover:bg-accent/15 text-foreground/80 flex items-center justify-center"
          >
            <MoreHorizontal className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
