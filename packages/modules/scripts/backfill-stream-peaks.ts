#!/usr/bin/env tsx
/**
 * One-shot backfill — populate `m_stream_tracks.peaks_json` for
 * every track that already has audio but no peaks yet.
 *
 * Run:
 *   pnpm -F @modules-fm/modules backfill:stream-peaks
 *
 * Idempotent. Walks every row where `peaks_json IS NULL AND
 * audio_asset_id IS NOT NULL`, downloads via signed URL, decodes
 * with `audio-decode` (Node-side counterpart of the browser
 * worker's `OfflineAudioContext.decodeAudioData`), downsamples to
 * 140 bins via the shared mean-abs helper, writes back.
 *
 * Kept post-slice as a future-proofing tool — re-runnable if a
 * future migration ever wipes the column or someone bulk-imports
 * tracks via direct DB insert. Standard upload flow already
 * extracts peaks at upload time via the Web Worker, so this
 * shouldn't run more than once per legacy track.
 *
 * Dep choice — `audio-decode`: pure-JS / WASM decoder for
 * mp3 / m4a / aac / wav / flac / ogg / opus / webm. Same format
 * coverage as the browser worker; no ffmpeg / no native binaries.
 */

import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import decodeAudio from 'audio-decode';

import { db } from '@modules-fm/db';
import { assets } from '@modules-fm/db/schema/core';
import { signAudioReadUrl } from '@modules-fm/db/storage/server';
import { downsamplePeaksMeanAbs } from '@modules-fm/ui/audio';

import { streamTracks } from '../src/stream/schema';

const PEAK_BINS = 140;
const SIGNED_URL_TTL_SECONDS = 60 * 5; // long enough for the fetch + decode

type Stats = {
  candidates: number;
  succeeded: number;
  failed: number;
  skipped: number;
};

async function main(): Promise<void> {
  const stats: Stats = { candidates: 0, succeeded: 0, failed: 0, skipped: 0 };

  const rows = await db
    .select({
      id: streamTracks.id,
      title: streamTracks.title,
      tenantId: streamTracks.tenantId,
      storageKey: assets.storageKey,
    })
    .from(streamTracks)
    .innerJoin(assets, eq(assets.id, streamTracks.audioAssetId))
    .where(
      and(
        isNull(streamTracks.peaksJson),
        isNotNull(streamTracks.audioAssetId),
      ),
    );

  stats.candidates = rows.length;
  console.log(
    `[backfill] ${rows.length} track(s) need peaks. Bin count: ${PEAK_BINS}.`,
  );

  for (const row of rows) {
    const url = await signAudioReadUrl(row.storageKey, SIGNED_URL_TTL_SECONDS);
    if (!url) {
      console.warn(`[skip] ${row.title} — failed to sign read URL`);
      stats.skipped += 1;
      continue;
    }

    const t0 = performance.now();
    try {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`fetch ${res.status} ${res.statusText}`);
      }
      const buf = await res.arrayBuffer();
      // `audio-decode` v3 returns `{ channelData: Float32Array[],
      // sampleRate }` — not an AudioBuffer like the browser's
      // `decodeAudioData`. Channel 0 only, same as the worker.
      const decoded = await decodeAudio(buf);
      const channel = decoded.channelData[0];
      if (!channel) {
        throw new Error('decoded audio has no channels');
      }
      const peaks = downsamplePeaksMeanAbs(channel, PEAK_BINS);

      await db
        .update(streamTracks)
        .set({ peaksJson: peaks, updatedAt: new Date() })
        .where(eq(streamTracks.id, row.id));

      const elapsed = Math.round(performance.now() - t0);
      console.log(`[ok]   ${row.title} (${elapsed}ms)`);
      stats.succeeded += 1;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[fail] ${row.title} — ${message}`);
      stats.failed += 1;
    }
  }

  console.log(
    `\n[backfill] done. candidates=${stats.candidates} succeeded=${stats.succeeded} failed=${stats.failed} skipped=${stats.skipped}`,
  );
  process.exit(stats.failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('[backfill] fatal', err);
  process.exit(1);
});
