/**
 * `@modules-fm/audio-ui` — barrel for audio-specific React primitives.
 *
 * Two families coexist here:
 *
 * 1. The vendored audio-ui.xyz `<AudioPlayer>` and friends, pulled in via
 *    `npx shadcn@latest add @audio/<name>`. Their internal shadcn-flavoured
 *    primitives (button, dialog, …) live alongside but are NOT re-exported
 *    from this barrel — they're internal to the player. Use
 *    `@modules-fm/ui/components/...` for generic primitives instead.
 *
 * 2. Audio-specific surface primitives added in slice E.5: Waveform,
 *    Equalizer, Artwork, MiniPlayer, TrackRow, AlbumHeader, AlbumCard,
 *    VideoFrame, SingleHeader. These are controlled components that
 *    compose with `useAudioStore` at the call site.
 *
 * To re-pull upstream player updates:
 *   pnpm --filter @modules-fm/audio-ui exec npx shadcn@latest add @audio/player --overwrite
 */

// ── Vendored audio-ui.xyz player ───────────────────────────────────
export {
  audioPlayerVariants,
  AudioProvider,
  AudioPlayer,
  AudioPlayerButton,
  AudioPlayerControlBar,
  AudioPlayerControlGroup,
  AudioPlayerTimeDisplay,
  AudioPlayerSeekBar,
  AudioPlayerVolume,
  AudioPlayerPlay,
  AudioPlayerRewind,
  AudioPlayerFastForward,
  AudioPlayerSkipForward,
  AudioPlayerSkipBack,
  AudioTrack,
  AudioTrackList,
  AudioQueuePreferences,
  AudioQueueRepeatMode,
  AudioQueueShuffle,
  AudioQueue,
  AudioPlaybackSpeed,
} from "./components/audio/player";

// ── Sortable list (for reorder UIs in the dashboard manager) ───────
export {
  SortableList,
  SortableItem,
  SortableDragHandle,
} from "./components/ui/sortable-list";

// ── Audio-specific primitives (slice E.5) ──────────────────────────
export { Equalizer } from "./components/audio/equalizer";
export { Artwork, ArtworkPlaceholder } from "./components/audio/artwork";
export { Waveform } from "./components/audio/waveform";
export { TrackRow } from "./components/audio/track-row";
export { AlbumHeader } from "./components/audio/album-header";
export { AlbumCard } from "./components/audio/album-card";
export { MiniPlayer, LiveMiniPlayer } from "./components/audio/mini-player";
export { VideoFrame } from "./components/audio/video-frame";
export { SingleHeader } from "./components/audio/single-header";
export type { SingleHeaderMode } from "./components/audio/single-header";
export { StreamWindow } from "./components/audio/stream-window";
export { StreamChromeBar } from "./components/audio/stream-chrome-bar";

// ── Store + utilities ──────────────────────────────────────────────
export { useAudioStore } from "./lib/audio-store";
export type { AudioStore, RepeatMode, InsertMode } from "./lib/audio-store";
export { formatDuration } from "./lib/html-audio";
export type { Track } from "./lib/html-audio";
export { hexToRgb } from "./lib/hex";
