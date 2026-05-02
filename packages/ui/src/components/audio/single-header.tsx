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
  Share2,
  Video,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { Artwork } from "./artwork";
import { VideoFrame } from "./video-frame";

export type SingleHeaderMode = "cover" | "video-inline" | "video-fullscreen";

type SingleData = {
  name: string;
  artist: string;
  cover?: string | null;
  label?: string;
  releaseDate?: string;
  duration?: string;
  /** Optional metadata chips. */
  bpm?: number | string;
  key?: string;
  /** Music-video fields (slice F-G plumbing — null in mock data for now). */
  videoUrl?: string | null;
  videoPoster?: string | null;
  videoDirector?: string;
  videoLength?: string;
};

type SingleHeaderProps = {
  single: SingleData;
  accent?: string;
  description?: string | null;
  /** Hero variant — `cover` (default), `video-inline` (16:9 above title),
   *  `video-fullscreen` (deferred to slice G). */
  mode?: SingleHeaderMode;
  /** Audio play state from `useAudioStore`. */
  audioPlaying: boolean;
  onToggleAudio: () => void;
  /** Optional video play state — only used in video modes. */
  videoPlaying?: boolean;
  onToggleVideo?: () => void;
  onExpandVideo?: () => void;
  className?: string;
};

/**
 * Hero block for /music/tracks/[slug]. In `cover` mode the artwork sits
 * inline with the title. In `video-inline` the 16:9 <VideoFrame> takes
 * the hero slot and meta drops below.
 *
 * The component is controlled — wire `audioPlaying`/`onToggleAudio` to
 * `useAudioStore` for live behaviour.
 */
export function SingleHeader({
  single,
  accent = "#22d3a3",
  description,
  mode = "cover",
  audioPlaying,
  onToggleAudio,
  videoPlaying = false,
  onToggleVideo,
  onExpandVideo,
  className,
}: SingleHeaderProps) {
  const showVideo = mode === "video-inline" || mode === "video-fullscreen";
  const hasVideo = !!single.videoUrl;
  const watchVideoLabel = mode === "video-inline" ? "Hide video" : "Watch video";
  return (
    <div className={cn("flex flex-col gap-7", className)}>
      {showVideo ? (
        <div style={{ width: "100%", aspectRatio: "16 / 9", maxHeight: 460 }}>
          <VideoFrame
            poster={single.videoPoster}
            accent={accent}
            label={`${single.name.toUpperCase()} — ${single.artist.toUpperCase()}`}
            director={single.videoDirector}
            duration={single.videoLength}
            playing={videoPlaying}
            onTogglePlay={onToggleVideo ?? (() => {})}
            onExpand={onExpandVideo}
          />
        </div>
      ) : (
        <div className="flex flex-col items-start gap-5 md:flex-row md:items-end md:gap-7">
          <Artwork
            src={single.cover}
            label={single.label}
            accent={accent}
            size={220}
            radius={16}
            className="w-[200px] md:w-auto"
          />
          <div className="flex-1 pb-0 md:pb-2 min-w-0 w-full">
            <div className="text-[10.5px] tracking-[0.16em] uppercase text-muted-foreground/85 mb-2 flex items-center gap-2 flex-wrap">
              <span>Single</span>
              {single.releaseDate ? (
                <>
                  <span className="text-foreground/25">·</span>
                  <span>{single.releaseDate}</span>
                </>
              ) : null}
              {hasVideo ? (
                <>
                  <span className="text-foreground/25">·</span>
                  <span
                    className="flex items-center gap-1.5"
                    style={{ color: accent }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ background: accent }}
                    />{" "}
                    Music video
                  </span>
                </>
              ) : null}
            </div>
            <h1
              className="font-semibold leading-[1.02] tracking-[-0.025em] mb-2 text-foreground"
              style={{ fontSize: "clamp(36px, 9vw, 60px)" }}
            >
              {single.name}
            </h1>
            <div className="flex items-center gap-1 text-[14px] text-muted-foreground hover:text-foreground/85 cursor-pointer w-fit mb-4">
              {single.artist} <ChevronRight className="size-3" />
            </div>
            {(single.duration || single.bpm || single.key) && (
              <div className="flex items-center gap-4 text-[12px] text-muted-foreground/85 tabular-nums">
                {single.duration ? <span>{single.duration}</span> : null}
                {single.duration && single.bpm ? (
                  <span className="text-foreground/20">·</span>
                ) : null}
                {single.bpm ? <span>{single.bpm} BPM</span> : null}
                {single.bpm && single.key ? (
                  <span className="text-foreground/20">·</span>
                ) : null}
                {single.key ? <span>{single.key}</span> : null}
              </div>
            )}
          </div>
        </div>
      )}

      {showVideo ? (
        <div className="flex items-end justify-between gap-6">
          <div className="min-w-0">
            <div className="text-[10.5px] tracking-[0.16em] uppercase text-muted-foreground/85 mb-2 flex items-center gap-2">
              <span>Single</span>
              {single.releaseDate ? (
                <>
                  <span className="text-foreground/25">·</span>
                  <span>{single.releaseDate}</span>
                </>
              ) : null}
            </div>
            <h1
              className="font-semibold leading-[1.04] tracking-[-0.022em] mb-1.5 truncate text-foreground"
              style={{ fontSize: "44px" }}
            >
              {single.name}
            </h1>
            <div className="flex items-center gap-1 text-[13.5px] text-muted-foreground w-fit">
              {single.artist} <ChevronRight className="size-3" />
            </div>
          </div>
          {(single.duration || single.bpm || single.key) && (
            <div className="flex items-center gap-4 text-[12px] text-muted-foreground/85 tabular-nums flex-shrink-0 pb-1">
              {single.duration ? <span>{single.duration}</span> : null}
              {single.duration && single.bpm ? (
                <span className="text-foreground/20">·</span>
              ) : null}
              {single.bpm ? <span>{single.bpm} BPM</span> : null}
              {single.bpm && single.key ? (
                <span className="text-foreground/20">·</span>
              ) : null}
              {single.key ? <span>{single.key}</span> : null}
            </div>
          )}
        </div>
      ) : null}

      {description?.trim() ? (
        <p
          className="text-[14px] leading-[1.6] text-foreground/65 max-w-[640px] -mt-2"
          style={{ textWrap: "pretty" }}
        >
          {description}
        </p>
      ) : null}

      {/* Pill action row matching the reference single-page mockup. */}
      <div className="flex items-center gap-2 -mt-1 flex-wrap">
        <Button
          onClick={onToggleAudio}
          className="rounded-full h-10 px-6 gap-2 text-[13.5px]"
        >
          {audioPlaying ? <Pause className="size-3.5" /> : <Play className="size-3" />}
          {audioPlaying ? "Pause" : "Play song"}
        </Button>
        {hasVideo && onToggleVideo ? (
          <Button
            variant="secondary"
            onClick={onToggleVideo}
            className="rounded-full h-10 px-5 gap-2 bg-card/30 border border-border/60"
          >
            <Video className="size-3" />
            {watchVideoLabel}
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
          aria-label="Share"
          className="size-10 rounded-full border border-border/60 bg-card/30 hover:bg-accent/15 text-foreground/80 flex items-center justify-center"
        >
          <Share2 className="size-4" />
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
  );
}
