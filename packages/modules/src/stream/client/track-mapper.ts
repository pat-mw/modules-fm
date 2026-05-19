import type { Track } from '@modules-fm/ui/audio';

import type { AlbumRow, TrackRow } from '../server/types';

/**
 * Convert one of our `TrackRow`s into the audio-ui `Track` shape the
 * player consumes. Mechanical mapping — the column names we picked
 * for `TrackRow` already line up with audio-ui's optional fields.
 *
 * Pass the album + tenant-name context separately so the same row
 * can be played in different contexts (album page vs standalone
 * track page) with the right metadata visible in the mini-player.
 */
export function trackRowToTrack(
  row: TrackRow,
  ctx: { album?: AlbumRow | null; artist?: string } = {},
): Track {
  return {
    id: row.id,
    url: row.audioUrl,
    title: row.title,
    artist: ctx.artist,
    artwork: row.coverUrl ?? ctx.album?.coverUrl ?? undefined,
    duration: row.durationSec ?? undefined,
    album: ctx.album?.title,
  };
}

export function trackRowsToTracks(
  rows: TrackRow[],
  ctx: { album?: AlbumRow | null; artist?: string } = {},
): Track[] {
  return rows.map((r) => trackRowToTrack(r, ctx));
}
