"use client";

import { $htmlAudio } from "./html-audio";
import { $webAudio } from "./web-audio";

// `declaration: true` in our shared tsconfig forces `tsc` to emit a typed
// .d.ts for the inferred return of `useAudio()`. Without explicit types,
// TS would expose the anonymous-class internals of `$htmlAudio` /
// `$webAudio` (TS4094). Type the return shape against the public surface.
type UseAudio = {
  htmlAudio: typeof $htmlAudio;
  webAudio: typeof $webAudio;
};

/**
 * Unified React hook to access both HTML Audio and Web Audio API instances
 * - htmlAudio: For HTML5 audio playback (tracks, streaming)
 * - webAudio: For Web Audio API (synthesis, effects, sound effects)
 *
 * @returns An object with both audio instances
 *
 * @example
 * ```tsx
 * const { htmlAudio, webAudio } = useAudio();
 *
 * // Use HTML Audio for playback
 * await htmlAudio.load({ url: track.url });
 * htmlAudio.play();
 *
 * // Use Web Audio for synthesis
 * const ctx = webAudio.getContext();
 * const oscillator = ctx.createOscillator();
 * ```
 */
export function useAudio(): UseAudio {
  return {
    htmlAudio: $htmlAudio,
    webAudio: $webAudio,
  };
}
