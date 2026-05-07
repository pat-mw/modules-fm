'use client';

import { useRef, useState } from 'react';
import { Loader2, Music, Trash2, Upload } from 'lucide-react';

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

const ALLOWED_AUDIO_MIME =
  'audio/mpeg,audio/mp4,audio/aac,audio/wav,audio/x-wav,audio/flac,audio/ogg,audio/webm';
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

type Selection = {
  assetId: string;
  filename: string;
  durationSec: number | null;
  sizeBytes: number;
  mimeType: string;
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
    try {
      if (file.size > MAX_SIZE_BYTES) {
        throw new Error(
          `File too large: ${(file.size / 1024 / 1024).toFixed(1)} MB. Max ${MAX_SIZE_BYTES / 1024 / 1024} MB.`,
        );
      }
      const durationSec = await probeAudioDuration(file);

      setProgressLabel('Signing…');
      const signed = await orpcClient.assets.signUpload({
        filename: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
      });
      if (signed.assetClass !== 'audio') {
        throw new Error(
          `Server classified file as "${signed.assetClass}", expected "audio".`,
        );
      }

      setProgressLabel('Uploading…');
      const putResp = await fetch(signed.uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'content-type': file.type },
      });
      if (!putResp.ok) {
        throw new Error(
          `Storage PUT failed: ${putResp.status} ${putResp.statusText}`,
        );
      }

      setProgressLabel('Registering…');
      await orpcClient.assets.register({
        assetId: signed.assetId,
        storageKey: signed.storageKey,
        mimeType: file.type,
        sizeBytes: file.size,
      });

      onChange({
        assetId: signed.assetId,
        filename: file.name,
        durationSec,
        sizeBytes: file.size,
        mimeType: file.type,
      });
      setOpen(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : String(err));
    } finally {
      setUploading(false);
      setProgressLabel(null);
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
