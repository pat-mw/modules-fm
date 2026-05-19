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
  /**
   * Cover artwork's asset id. `null` when no cover is set. Surfaced
   * alongside `coverUrl` so dashboard editors can pre-select the
   * existing asset in the `<AssetPicker>` without an extra
   * lookup. Public tier callers don't strictly need this — they
   * render via `coverUrl` — but it's stable and cheap to pass.
   */
  coverAssetId: string | null;
  description: string | null;
  externalLinks: Record<string, string> | null;
  /**
   * Per-album accent colour (hex, e.g. "#22d3a3"). Drives waveform
   * playhead glow, equalizer-on-active rows, AlbumCard gradients,
   * and the Play-FAB shadow. Data, not theme — artists pick this
   * per album when curating. Drizzle column lands in slice F.
   */
  accent: string;
  /**
   * Visibility tier — `'public'` rows are listed in catalog blocks;
   * `'private'` rows are hidden from public catalog reads (only
   * exposed when the caller is a tenant member or via a share
   * link). The `'public'` tier in `loadAlbums` already filters
   * `visibility = 'public'`, so public-tier callers will only ever
   * see `'public'` here; auth-tier callers (dashboard) see both.
   */
  visibility: 'public' | 'private';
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
  /** Cover asset id — see `AlbumRow.coverAssetId` for rationale. */
  coverAssetId: string | null;
  /**
   * Audio asset id — `null` for shell rows (track exists but no
   * file uploaded). The dashboard editor needs this to pre-show
   * the existing audio in the `<AudioAssetPicker>`; public catalog
   * reads always have it set (tracks without audio are filtered
   * out at `queries.ts`).
   */
  audioAssetId: string | null;
  position: number | null;
  /**
   * Per-album accent (hex) propagated onto the track so the
   * client-side mini-player can resolve it without a separate
   * accent map lookup. Same value for every track on the same
   * album. `null` for singles (no album).
   */
  accent: string | null;
  /**
   * 140 normalised peaks (`[0..1]`) extracted browser-side at upload
   * via the peak-extractor Web Worker. Drives the real `<Waveform>`
   * silhouette. `null` for legacy rows (uploaded before this slice)
   * or tracks whose decode failed at upload — those render via the
   * existing LCG fallback in `<Waveform>`.
   */
  peaks: number[] | null;
  /** See `AlbumRow.visibility`. */
  visibility: 'public' | 'private';
};
