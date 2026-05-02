"use client";

import { type ReactNode } from "react";
import { useAudioProvider } from "./use-audio-provider";
import type { Track } from "./html-audio";

/**
 * Tiny wrapper that boots the audio engine (HTML5 audio element + state
 * synchronisation) for the subtree it wraps. Mount it once near the
 * root of any surface that needs playback — visitors then see the same
 * shared queue/transport state across components below it.
 *
 * `tracks` is an optional initial queue. Most production callers leave
 * it empty and dispatch via `useAudioStore.setQueueAndPlay(...)` from
 * a Play button.
 */
export function AudioProvider({
  tracks = [],
  children,
}: {
  tracks?: Track[];
  children: ReactNode;
}) {
  useAudioProvider({ tracks });
  return <>{children}</>;
}
