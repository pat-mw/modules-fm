/**
 * `@modules-fm/audio-ui` — barrel for the vendored audio-ui.xyz components.
 *
 * Sources are pulled in by `npx shadcn@latest add @audio/<name>` against
 * the `@audio` registry declared in this workspace's `components.json`.
 * That installs the audio-ui player + its base-luma-flavoured shadcn
 * primitives (button, dialog, tooltip, etc.) into this workspace —
 * keeping them isolated from the radix-flavoured primitives in
 * `@modules-fm/ui`. The two coexist because the audio-ui player source
 * uses base-ui idioms (`render={...}`, `closeOnClick`) that don't
 * round-trip through radix's API.
 *
 * To re-pull upstream changes:
 *   pnpm --filter @modules-fm/audio-ui exec npx shadcn@latest add @audio/player --overwrite
 */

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

export {
  SortableList,
  SortableItem,
  SortableDragHandle,
} from "./components/ui/sortable-list";

export { useAudioStore } from "./lib/audio-store";
export type { AudioStore, RepeatMode, InsertMode } from "./lib/audio-store";
export { formatDuration } from "./lib/html-audio";
export type { Track } from "./lib/html-audio";
