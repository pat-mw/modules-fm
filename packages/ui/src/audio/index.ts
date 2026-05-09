/**
 * Audio barrel — engine + UI primitives.
 *
 * Salvaged from the (now-removed) `@modules-fm/audio-ui` workspace into
 * `@modules-fm/ui` so the audio components are scanned by the same
 * Tailwind config + inherit the same shadcn theme tokens as the rest of
 * the design system.
 *
 * Two layers ship from here:
 *
 * 1. **Engine** — `<AudioProvider>`, `useAudioStore`, `useAudio`,
 *    `formatDuration`, `Track` type. The state store + HTML5 audio
 *    element glue. No visuals.
 *
 * 2. **UI primitives** — `<MiniPlayer>` / `<LiveMiniPlayer>`,
 *    `<AlbumHeader>`, `<AlbumCard>`, `<TrackRow>`, `<Waveform>`,
 *    `<Equalizer>`, `<Artwork>`, `<VideoFrame>`, `<SingleHeader>`,
 *    `<StreamWindow>`, `<StreamChromeBar>`. Visual surface composed
 *    against the engine.
 *
 * Both layers re-export from one barrel so callers use a single
 * import path: `@modules-fm/ui/audio`.
 */

// ── Engine ─────────────────────────────────────────────────────────
export { AudioProvider } from "./audio-provider";
export { useAudio } from "./use-audio";
export { useAudioProvider } from "./use-audio-provider";
export {
  useAudioStore,
  type AudioStore,
  type RepeatMode,
  type InsertMode,
} from "./store";
export { formatDuration, type Track } from "./html-audio";
export { downsamplePeaksMeanAbs } from "./peak-utils";

// ── UI primitives ──────────────────────────────────────────────────
export { Equalizer } from "../components/audio/equalizer";
export { Artwork, ArtworkPlaceholder } from "../components/audio/artwork";
export { Waveform } from "../components/audio/waveform";
export { TrackRow } from "../components/audio/track-row";
export { AlbumHeader } from "../components/audio/album-header";
export { AlbumCard } from "../components/audio/album-card";
export {
  MiniPlayer,
  LiveMiniPlayer,
} from "../components/audio/mini-player";
export { NowPlayingSheet } from "../components/audio/now-playing-sheet";
export { VideoFrame } from "../components/audio/video-frame";
export {
  SingleHeader,
  type SingleHeaderMode,
} from "../components/audio/single-header";
export { StreamWindow } from "../components/audio/stream-window";
export { StreamChromeBar } from "../components/audio/stream-chrome-bar";
export {
  AudioAssetPicker,
  type AudioAssetPickerOrpc,
} from "../components/audio/audio-asset-picker";

// ── Sortable list (used by dashboard manager) ─────────────────────
export {
  SortableList,
  SortableItem,
  SortableDragHandle,
} from "../components/sortable-list";

// ── Hex util ───────────────────────────────────────────────────────
export { hexToRgb } from "../lib/hex";
