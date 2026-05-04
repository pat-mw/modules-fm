import { MOCK_ALBUMS, MOCK_TRACKS } from '../server/mock-data';

/**
 * trackId → per-album accent (hex) lookup. Built once at module load
 * from the mock data so both `<PersistentMiniPlayer>` and
 * `<PersistentNowPlayingSheet>` can resolve waveform glow / EQ
 * indicator colour without coupling to the audio-ui store.
 *
 * Slice F: replace this with a server-driven map fetched alongside
 * the page bundle (or a client-side cache keyed by tenant_id +
 * album_id).
 */
const TRACK_ACCENT = (() => {
  const albumAccent = new Map<string, string>();
  for (const a of MOCK_ALBUMS) albumAccent.set(a.id, a.accent);
  const out = new Map<string, string>();
  for (const t of MOCK_TRACKS) {
    if (t.albumId) {
      const accent = albumAccent.get(t.albumId);
      if (accent) out.set(t.id, accent);
    }
  }
  return out;
})();

export function trackIdToAccent(trackId: string): string | undefined {
  return TRACK_ACCENT.get(trackId);
}
