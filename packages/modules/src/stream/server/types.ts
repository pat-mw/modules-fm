/**
 * Public-facing data shapes returned by the `stream` oRPC router.
 *
 * Stable across slices C → F so frontend code can compile against
 * them before real data lands. Slice D returns mock rows of these
 * shapes; slice F switches the source to Drizzle reads against
 * `m_stream_albums` / `m_stream_tracks` (matching column names so
 * the row → DTO mapping is mechanical).
 *
 * These live in their own file (rather than alongside the router)
 * so package-boundary type inference stays portable: `appRouter`
 * in `@modules-fm/router` would otherwise need to import a deep
 * sibling path through `node_modules`, which TS rejects with TS2742.
 * Exposing a dedicated `./stream/server/types` entry in
 * `@modules-fm/modules`'s exports field is the cure.
 */

/**
 * Album shape returned by `stream.albums`, `latest`, `album` (and
 * their `public.*` mirrors). Same shape regardless of tier.
 */
export type AlbumRow = {
  id: string;
  slug: string;
  title: string;
  releaseDate: string;
  genre: string | null;
  coverUrl: string | null;
  description: string | null;
  externalLinks: Record<string, string> | null;
  /**
   * Per-album accent colour (hex, e.g. "#22d3a3"). Drives waveform
   * playhead glow, equalizer-on-active rows, AlbumCard gradients,
   * and the Play-FAB shadow. Data, not theme — artists pick this
   * per album when curating. Drizzle column lands in slice F.
   */
  accent: string;
};

/**
 * Public-facing track shape. Subset of the audio-ui `Track` type the
 * player consumes — slice E maps `TrackRow` → `Track` inside each
 * block's `useData` hook.
 */
export type TrackRow = {
  id: string;
  slug: string;
  albumId: string | null;
  title: string;
  durationSec: number | null;
  audioUrl: string;
  coverUrl: string | null;
  position: number | null;
  /**
   * Per-album accent (hex) propagated onto the track so the
   * client-side mini-player can resolve it without a separate
   * accent map lookup. Same value for every track on the same
   * album. `null` for singles (no album).
   */
  accent: string | null;
};
