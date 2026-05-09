'use client';

import { useRef, useState } from 'react';
import { Loader2, Music, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';

import { dbgTrace } from '../../audio/debug-trace';
import { downsamplePeaksMeanAbs } from '../../audio/peak-utils';

import { Button } from '../button';
import {
  DialogDrawer,
  DialogDrawerContent,
  DialogDrawerDescription,
  DialogDrawerHeader,
  DialogDrawerTitle,
  DialogDrawerTrigger,
} from '../dialog-drawer';
import { cn } from '../../lib/utils';
import { formatDuration } from '../../audio';

/**
 * Structural shape of the oRPC client `AudioAssetPicker` consumes.
 * Keeps the audio-ui boundary identical to `<AssetPicker>` — modules
 * pass `useModuleOrpc()` (or the appRouter narrowing) as the prop
 * without `@modules-fm/ui` taking a hard dep on the orpc package.
 *
 * The slice G `assets.signUpload` extension returns
 * `{ bucket, assetClass, ... }` alongside the standard fields. We
 * accept those without reading them client-side — the bucket is
 * decided server-side by mime class; the client just `PUT`s to the
 * signed URL.
 */
export type AudioAssetPickerOrpc = {
  assets: {
    signUpload: (input: {
      filename: string;
      mimeType: string;
      sizeBytes: number;
    }) => Promise<{
      assetId: string;
      assetClass: 'image' | 'audio';
      bucket: string;
      storageKey: string;
      uploadUrl: string;
      token: string;
    }>;
    register: (input: {
      assetId: string;
      storageKey: string;
      mimeType: string;
      sizeBytes: number;
    }) => Promise<unknown>;
  };
};

// Mirrors the server allow-list in `packages/orpc/src/routers/assets.ts`.
// Includes every alias browsers / DAWs report in the wild (e.g.
// `audio/x-m4a` from Android Chrome, `audio/x-aiff` from Logic exports);
// each non-canonical alias normalises to a canonical extension server-
// side via `MIME_TO_EXT`.
const ALLOWED_AUDIO_MIME = [
  // MP3
  'audio/mpeg',
  'audio/mp3',
  // M4A
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  // AAC
  'audio/aac',
  'audio/x-aac',
  // WAV
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/vnd.wave',
  // FLAC
  'audio/flac',
  'audio/x-flac',
  // OGG / Vorbis
  'audio/ogg',
  'audio/vorbis',
  // Opus
  'audio/opus',
  'audio/x-opus',
  // WebM
  'audio/webm',
  // AIFF
  'audio/aiff',
  'audio/x-aiff',
].join(',');
const MAX_SIZE_BYTES = 150 * 1024 * 1024; // mirror server (per `assets.ts`)

/**
 * Probe an audio file's duration via `<audio preload="metadata">`.
 * Returns `null` when the browser can't decode the headers (rare —
 * happens with truncated MP3s or some FLAC variants). Caller writes
 * `null` to the track row and a server-side cron can backfill later.
 */
async function probeAudioDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';
    const cleanup = () => URL.revokeObjectURL(url);
    audio.addEventListener('loadedmetadata', () => {
      cleanup();
      const seconds = Number.isFinite(audio.duration) ? audio.duration : null;
      resolve(seconds === null ? null : Math.round(seconds));
    });
    audio.addEventListener('error', () => {
      cleanup();
      resolve(null);
    });
    audio.src = url;
  });
}

/** Bin count must match `<Waveform barCount>` default. */
const PEAK_BINS = 140;

/**
 * Extract waveform peaks on the main thread via
 * `OfflineAudioContext.decodeAudioData` and the shared mean-abs
 * downsample helper. Returns 140 floats in `[0..1]` on success, or
 * `null` on any decode / unsupported-browser error (caller writes
 * null → `<Waveform>` falls back to LCG).
 *
 * **Why main thread, not a worker.** The Web Audio API
 * (AudioContext / OfflineAudioContext) is NOT exposed in Worker
 * scopes in any production browser today — Chrome, Firefox, and
 * Safari all gate it to window. Browser decoders run native /
 * off-thread internally, so awaiting `decodeAudioData` doesn't
 * actually block the main thread for the heavy work; the
 * synchronous downsample loop after it is ~50ms for a 4-min mp3
 * and well within frame budget on any device the picker runs on.
 *
 * If browsers ever expose Web Audio to workers, this can move
 * back to a worker (the previous worker file lived at
 * `packages/ui/src/audio/peak-extractor.worker.ts`).
 */
async function extractPeaks(file: File): Promise<number[] | null> {
  if (typeof window === 'undefined') return null;
  const Ctor =
    (typeof window.OfflineAudioContext !== 'undefined' &&
      window.OfflineAudioContext) ||
    (window as unknown as {
      webkitOfflineAudioContext?: typeof OfflineAudioContext;
    }).webkitOfflineAudioContext;
  if (!Ctor) {
    dbgTrace('peak-extractor:no-offline-audio-context');
    return null;
  }
  try {
    const buf = await file.arrayBuffer();
    // Disposable host for decodeAudioData. We never render —
    // length:1, sampleRate:44100 is the universally-accepted
    // minimum that satisfies the constructor.
    const ctx = new Ctor(1, 1, 44100);
    const decoded = await ctx.decodeAudioData(buf);
    return downsamplePeaksMeanAbs(decoded.getChannelData(0), PEAK_BINS);
  } catch (err) {
    dbgTrace('peak-extractor:decode-failed', {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

type Selection = {
  assetId: string;
  filename: string;
  durationSec: number | null;
  sizeBytes: number;
  mimeType: string;
  /**
   * 140 normalised peaks (`[0..1]`) from the peak-extractor worker.
   * `null` when the decode failed (truncated file, unsupported
   * codec, or worker spawn error). Server stores null →
   * `<Waveform>` falls back to the LCG silhouette.
   */
  peaks: number[] | null;
} | null;

/**
 * Single-audio picker. Mirrors `<AssetPicker>` for audio mimes:
 * click → drawer with a single Upload tab. Drag-drop or click to
 * pick a file → browser-side duration probe → signed-URL upload to
 * the private `tenant-audio` bucket → `assets.register` →
 * `onChange({ assetId, durationSec })` fires.
 *
 * Slice G ships the primitive; slice H wires it into the dashboard
 * track editor (`durationSec` lands on `m_stream_tracks.durationSec`,
 * `assetId` on `m_stream_tracks.audioAssetId`).
 *
 * The "current selection" thumbnail is text-only (filename +
 * duration) — we don't render `<audio controls>` for the picker
 * trigger to keep the dashboard editor compact. Listening can happen
 * in the dashboard manager's per-row inline player (slice H).
 */
export function AudioAssetPicker({
  selection,
  onChange,
  orpcClient,
  label,
  className,
}: {
  selection: Selection;
  onChange: (next: Selection) => void;
  orpcClient: AudioAssetPickerOrpc;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setUploadError(null);
    setUploading(true);
    setProgressLabel('Probing…');
    // Per-step logger. POSTs each event to `/api/debug-trace` so the
    // dev server log captures the trail even when the user is on a
    // mobile browser without devtools access.
    const log = (step: string, extra?: unknown) => {
      dbgTrace(`audio-picker:${step}`, extra);
    };

    // Capture any unhandled promise rejection or window error that
    // fires while this upload is in flight — those would otherwise
    // bubble to React's error overlay and silently unmount the drawer
    // tree.
    const onReject = (e: PromiseRejectionEvent) => {
      const r = e.reason;
      const message = r instanceof Error ? r.message : String(r);
      dbgTrace('window:unhandledrejection', { message });
      toast.error(`Upload crashed (rejection): ${message}`, {
        duration: 20_000,
      });
    };
    const onError = (e: ErrorEvent) => {
      dbgTrace('window:error', { message: e.message });
      toast.error(`Upload crashed (error): ${e.message}`, { duration: 20_000 });
    };
    // Mobile-only: when the OS file picker takes over, the tab goes
    // background. We log the visibility transitions so the server-
    // side trace shows whether the upload spans a hidden/visible flip
    // (and whether anything fires at the moment the tab wakes up).
    const onVisibility = () => {
      dbgTrace('visibility', { state: document.visibilityState });
    };
    const onPageHide = (e: PageTransitionEvent) => {
      dbgTrace('pagehide', { persisted: e.persisted });
    };
    const onPageShow = (e: PageTransitionEvent) => {
      dbgTrace('pageshow', { persisted: e.persisted });
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('unhandledrejection', onReject);
      window.addEventListener('error', onError);
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('pagehide', onPageHide);
      window.addEventListener('pageshow', onPageShow);
    }

    log('handleFile:start', {
      name: file.name,
      type: file.type,
      size: file.size,
    });
    try {
      if (file.size > MAX_SIZE_BYTES) {
        throw new Error(
          `File too large: ${(file.size / 1024 / 1024).toFixed(1)} MB. Max ${MAX_SIZE_BYTES / 1024 / 1024} MB.`,
        );
      }
      const durationSec = await probeAudioDuration(file);
      log('probe:done', { durationSec });

      // Run duration probe + peak extraction back-to-back rather
      // than concurrently — both want the file's bytes and decoding
      // a 4-min mp3 already keeps the worker thread saturated.
      // Soft-fails to null on any error; row stores null and
      // <Waveform> renders the LCG fallback.
      setProgressLabel('Analysing…');
      const peakStart = performance.now();
      const peaks = await extractPeaks(file);
      log('peaks:done', {
        ok: peaks !== null,
        bins: peaks?.length ?? 0,
        elapsedMs: Math.round(performance.now() - peakStart),
      });

      setProgressLabel('Signing…');
      const signed = await orpcClient.assets.signUpload({
        filename: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
      });
      log('sign:done', {
        assetId: signed.assetId,
        bucket: signed.bucket,
        urlPrefix: signed.uploadUrl.slice(0, 80),
      });
      if (signed.assetClass !== 'audio') {
        throw new Error(
          `Server classified file as "${signed.assetClass}", expected "audio".`,
        );
      }

      setProgressLabel('Uploading…');
      log('put:start');
      const putResp = await fetch(signed.uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'content-type': file.type },
      });
      log('put:done', {
        status: putResp.status,
        statusText: putResp.statusText,
      });
      if (!putResp.ok) {
        const body = await putResp.text().catch(() => '<unreadable>');
        throw new Error(
          `Storage PUT failed: ${putResp.status} ${putResp.statusText} — ${body.slice(0, 200)}`,
        );
      }

      setProgressLabel('Registering…');
      await orpcClient.assets.register({
        assetId: signed.assetId,
        storageKey: signed.storageKey,
        mimeType: file.type,
        sizeBytes: file.size,
      });
      log('register:done');

      onChange({
        assetId: signed.assetId,
        filename: file.name,
        durationSec,
        sizeBytes: file.size,
        mimeType: file.type,
        peaks,
      });
      setOpen(false);
      log('handleFile:success');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // Surface via toast — when this picker is mounted inside another
      // DialogDrawer, nested vaul drawers can dismount the inline
      // error before the user reads it. The toast lives outside the
      // drawer tree so it survives.
      toast.error(`Audio upload failed: ${message}`, { duration: 15_000 });
      // eslint-disable-next-line no-console
      console.error('[AudioAssetPicker] upload failed', err);
      setUploadError(message);
    } finally {
      setUploading(false);
      setProgressLabel(null);
      if (typeof window !== 'undefined') {
        window.removeEventListener('unhandledrejection', onReject);
        window.removeEventListener('error', onError);
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pagehide', onPageHide);
        window.removeEventListener('pageshow', onPageShow);
      }
    }
  };

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {label ? <label className="text-sm font-medium">{label}</label> : null}
      <DialogDrawer open={open} onOpenChange={setOpen}>
        <DialogDrawerTrigger asChild>
          <button
            type="button"
            className="border-border bg-card hover:bg-accent group relative flex h-20 w-full items-center justify-between gap-3 overflow-hidden rounded-md border border-dashed px-4 text-left text-sm transition-colors"
          >
            {selection ? (
              <>
                <Music className="text-muted-foreground size-5 shrink-0" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{selection.filename}</span>
                  <span className="text-muted-foreground text-xs">
                    {selection.durationSec != null
                      ? formatDuration(selection.durationSec)
                      : '—'}{' '}
                    · {(selection.sizeBytes / 1024 / 1024).toFixed(1)} MB
                  </span>
                </div>
              </>
            ) : (
              <div className="text-muted-foreground flex w-full items-center justify-center gap-2">
                <Music className="size-5" />
                <span>Click to upload audio</span>
              </div>
            )}
          </button>
        </DialogDrawerTrigger>
        <DialogDrawerContent>
          <DialogDrawerHeader>
            <DialogDrawerTitle>Upload audio</DialogDrawerTitle>
            <DialogDrawerDescription>
              MP3, M4A, AAC, WAV, FLAC, OGG, WebM. Max 150 MB. Stored
              privately and served via short-lived signed URLs.
            </DialogDrawerDescription>
          </DialogDrawerHeader>
          <div
            className="border-border hover:bg-accent/30 relative flex h-48 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed transition-colors"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              const file = e.dataTransfer.files?.[0];
              if (file) void handleFile(file);
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={ALLOWED_AUDIO_MIME}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFile(file);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
            />
            {uploading ? (
              <>
                <Loader2 className="text-muted-foreground size-6 animate-spin" />
                <span className="text-muted-foreground text-sm">
                  {progressLabel ?? 'Uploading…'}
                </span>
              </>
            ) : (
              <>
                <Upload className="text-muted-foreground size-6" />
                <span className="text-sm">Drop audio or click to choose</span>
                <span className="text-muted-foreground text-xs">
                  MP3, M4A, AAC, WAV, FLAC, OGG, WebM · max 150 MB
                </span>
              </>
            )}
          </div>
          {uploadError ? (
            <p className="text-destructive mt-2 text-sm">{uploadError}</p>
          ) : null}
          {selection ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
              className="mt-2 self-start"
            >
              <Trash2 className="mr-1 size-3" />
              Clear current audio
            </Button>
          ) : null}
        </DialogDrawerContent>
      </DialogDrawer>
    </div>
  );
}
