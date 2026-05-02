'use client';

import {
  AudioPlayer,
  AudioPlayerControlBar,
  AudioPlayerControlGroup,
  AudioPlayerPlay,
  AudioPlayerSeekBar,
  AudioPlayerSkipBack,
  AudioPlayerSkipForward,
  useAudioStore,
} from '@modules-fm/audio-ui';

/**
 * Sticky mini-player visible on every tenant page when the `stream`
 * module is enabled. Hidden until the visitor first triggers play
 * (queue empty → return null). Visible from then on (across in-site
 * navigation) until they click the close action (slice E follow-up).
 *
 * Shares the parent `AudioProvider`'s state — no `tracks` prop on
 * `<AudioPlayer>` so the player composes against the existing engine
 * instead of self-provisioning a second one.
 */
export function PersistentMiniPlayer() {
  const queueLen = useAudioStore((s) => s.queue.length);
  const currentTrack = useAudioStore((s) => s.currentTrack);

  if (queueLen === 0 || !currentTrack) return null;

  return (
    <div
      data-stream="mini-player"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto w-auto max-w-3xl"
      // pb-safe-area for iOS
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <AudioPlayer
        variant="default"
        size="sm"
        className="bg-card/95 supports-[backdrop-filter]:bg-card/80 shadow-lg ring-1 ring-foreground/10 backdrop-blur"
      >
        <AudioPlayerControlBar variant="compact">
          <div className="flex min-w-0 flex-1 items-center gap-3 px-2">
            {currentTrack.artwork ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={currentTrack.artwork}
                alt=""
                className="size-9 shrink-0 rounded object-cover"
              />
            ) : (
              <div className="bg-muted size-9 shrink-0 rounded" />
            )}
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">
                {currentTrack.title ?? 'Untitled'}
              </div>
              {currentTrack.artist ? (
                <div className="text-muted-foreground truncate text-xs">
                  {currentTrack.artist}
                </div>
              ) : null}
            </div>
          </div>

          <AudioPlayerControlGroup>
            <AudioPlayerSkipBack />
            <AudioPlayerPlay />
            <AudioPlayerSkipForward />
          </AudioPlayerControlGroup>
        </AudioPlayerControlBar>

        <div className="px-2 pb-1">
          <AudioPlayerSeekBar />
        </div>
      </AudioPlayer>
    </div>
  );
}
