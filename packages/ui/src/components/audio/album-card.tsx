"use client";

import { Button } from "../button";
import { ChevronRight, Play, Sparkles } from "lucide-react";
import { type MouseEvent } from "react";
import { cn } from "../../lib/utils";
import { hexToRgb } from "../../lib/hex";
import { Artwork } from "./artwork";

type AlbumCardData = {
  id: string;
  name: string;
  artist: string;
  cover?: string | null;
  /** Per-album accent (hex) — drives gradients + Play-button glow. */
  accent?: string;
  /** Total tracks in this album. */
  trackCount?: number;
  /** Friendly "updated" label, e.g. "today", "Apr 14". */
  lastUpdated?: string;
  /** Optional status pill ("New", "Live", etc). */
  status?: string;
  /** Eyebrow text used by the placeholder when there's no cover. */
  label?: string;
};

type AlbumCardProps = {
  album: AlbumCardData;
  variant?: "tile" | "row" | "feature";
  /** Hover-revealed Play FAB (or Play button on `feature`). */
  onPlay?: (album: AlbumCardData) => void;
  /** Click on cover/title — usually navigate to album detail. */
  onOpen?: (album: AlbumCardData) => void;
  active?: boolean;
  className?: string;
};

/**
 * Catalog atom. Three variants: `tile` (default grid card with hover-Play
 * FAB), `row` (compact horizontal item), `feature` (full-bleed hero card
 * with blurred-cover background).
 *
 * Click handlers are split: `onOpen` for navigate-to-album, `onPlay` for
 * dispatch-to-store. The Play button stops propagation so clicks on the
 * FAB do NOT also navigate.
 */
export function AlbumCard({
  album,
  variant = "tile",
  onPlay,
  onOpen,
  active = false,
  className,
}: AlbumCardProps) {
  const accent = album.accent ?? "#22d3a3";
  const handleOpen = () => onOpen?.(album);
  const handlePlay = (e: MouseEvent) => {
    e.stopPropagation();
    onPlay?.(album);
  };

  if (variant === "row") {
    return (
      <div
        onClick={handleOpen}
        className={cn(
          "group flex items-center gap-3 p-2 pr-3 rounded-xl cursor-pointer transition-colors border border-transparent",
          active ? "bg-accent/10 border-border" : "hover:bg-accent/5",
          className,
        )}
      >
        <div className="relative">
          <Artwork
            src={album.cover}
            label={album.label}
            accent={accent}
            size={48}
            radius={8}
            shadow={false}
          />
          {onPlay ? (
            <button
              type="button"
              onClick={handlePlay}
              className="absolute inset-0 m-auto h-7 w-7 rounded-full bg-black/55 backdrop-blur-sm text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
              aria-label={`Play ${album.name}`}
            >
              <Play className="size-2.5" />
            </button>
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] text-foreground/90 truncate font-medium">
            {album.name}
          </div>
          <div className="text-[12px] text-muted-foreground truncate">
            {album.artist}
          </div>
        </div>
        {album.lastUpdated ? (
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {album.lastUpdated}
          </span>
        ) : null}
      </div>
    );
  }

  if (variant === "feature") {
    return (
      <div
        onClick={handleOpen}
        className={cn(
          "group relative rounded-2xl overflow-hidden cursor-pointer",
          // Mobile (<sm): square-ish stack so the image gets vertical
          // room without forcing the text column into a 130px sliver.
          // Desktop (≥sm): the original 16:9 hero proportions.
          "aspect-[4/5] sm:aspect-[16/9]",
          className,
        )}
        style={{
          background: `linear-gradient(135deg, rgba(${hexToRgb(accent)},0.35), rgba(0,0,0,0.4))`,
          boxShadow:
            "0 30px 60px -20px rgba(0,0,0,0.6), inset 0 0 0 1px var(--border)",
        }}
      >
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: album.cover ? `url("${album.cover}")` : undefined,
            backgroundSize: "cover",
            backgroundPosition: "center",
            filter: "blur(28px) saturate(1.4)",
            transform: "scale(1.15)",
            opacity: 0.55,
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.65) 100%)",
          }}
        />
        <div className="relative h-full flex flex-col items-stretch sm:flex-row sm:items-end gap-4 sm:gap-6 p-5 sm:p-7">
          {/*
           * Wrapper drives the size so the Artwork primitive can stay
           * size-prop-free on mobile (its inline width/height would
           * otherwise outrank the responsive Tailwind classes). On
           * mobile the artwork fills the full content width — feels
           * more like a hero. Desktop pins it to 180px.
           */}
          <div className="w-full sm:w-[180px]">
            <Artwork
              src={album.cover}
              label={album.label}
              accent={accent}
              radius={14}
            />
          </div>
          <div className="flex-1 min-w-0 pb-1">
            <div className="text-[10.5px] tracking-[0.16em] uppercase text-foreground/55 mb-2 flex items-center gap-2">
              <Sparkles className="size-3" style={{ color: accent }} /> Latest release
            </div>
            <div className="text-foreground text-[26px] sm:text-[34px] font-semibold leading-tight tracking-[-0.02em] truncate">
              {album.name}
            </div>
            <div className="text-foreground/65 text-[13px] sm:text-[14px] truncate">
              {album.artist}
              {album.trackCount != null ? ` · ${album.trackCount} tracks` : null}
              {album.lastUpdated ? ` · updated ${album.lastUpdated}` : null}
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-4">
              {onPlay ? (
                <Button onClick={handlePlay}>
                  <Play className="size-3" /> Play
                </Button>
              ) : null}
              {onOpen ? (
                <Button
                  variant="secondary"
                  onClick={(e: MouseEvent) => {
                    e.stopPropagation();
                    onOpen(album);
                  }}
                >
                  Open album <ChevronRight className="size-3" />
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // tile (default)
  return (
    <div onClick={handleOpen} className={cn("group cursor-pointer", className)}>
      <div className="relative mb-3">
        <Artwork
          src={album.cover}
          label={album.label}
          accent={accent}
          radius={14}
        />
        {onPlay ? (
          <button
            type="button"
            onClick={handlePlay}
            className="absolute right-2.5 bottom-2.5 h-11 w-11 rounded-full bg-primary text-primary-foreground flex items-center justify-center opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all"
            style={{ boxShadow: `0 10px 25px rgba(${hexToRgb(accent)},0.45)` }}
            aria-label={`Play ${album.name}`}
          >
            <Play className="size-3.5" />
          </button>
        ) : null}
      </div>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] text-foreground/95 truncate font-medium">
            {album.name}
          </div>
          <div className="text-[12px] text-muted-foreground truncate">
            {album.artist}
          </div>
          <div className="text-[11px] text-muted-foreground/75 mt-1 flex items-center gap-2">
            {album.trackCount != null ? <span>{album.trackCount} tracks</span> : null}
            {album.trackCount != null && album.lastUpdated ? (
              <span className="text-foreground/20">·</span>
            ) : null}
            {album.lastUpdated ? <span>{album.lastUpdated}</span> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
