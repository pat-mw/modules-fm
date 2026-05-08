'use client';

import { useEffect, useState } from 'react';
import type { RouterClient } from '@orpc/server';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import {
  AudioAssetPicker,
  type AudioAssetPickerOrpc,
} from '@modules-fm/ui/audio';
import {
  AssetPicker,
  type AssetPickerOrpc,
} from '@modules-fm/ui/components/blocks/asset-picker';
import { Button } from '@modules-fm/ui/components/button';
import {
  DialogDrawer,
  DialogDrawerContent,
  DialogDrawerDescription,
  DialogDrawerFooter,
  DialogDrawerHeader,
  DialogDrawerTitle,
} from '@modules-fm/ui/components/dialog-drawer';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';
import {
  RadioGroup,
  RadioGroupItem,
} from '@modules-fm/ui/components/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@modules-fm/ui/components/select';

import type { streamRouter } from '../server/orpc';
import type { AlbumRow, TrackRow } from '../server/types';

/**
 * Track create / edit drawer for the stream dashboard.
 *
 * Wires to `streamRouter.trackCreate` / `trackUpdate`. Audio
 * uploading goes through `<AudioAssetPicker>` (slice G primitive
 * → private `tenant-audio` bucket, browser-side duration probe).
 *
 * Album selector includes a "Single / no album" option. When
 * launched from the Tracks tab without context the default is
 * "Single"; pass `defaultAlbumId` to pre-select an album when
 * launching from inside an album row.
 *
 * Cover artwork is optional and falls back to the album's cover
 * client-side at render time. The dashboard editor doesn't
 * surface that fallback — it just leaves the picker empty.
 */

type TrackStreamClient = RouterClient<{
  modules: {
    stream: {
      trackCreate: typeof streamRouter.trackCreate;
      trackUpdate: typeof streamRouter.trackUpdate;
    };
  };
}> &
  AssetPickerOrpc &
  AudioAssetPickerOrpc;

const TRACKS_KEY = ['stream', 'manager', 'tracks'];

type Mode = 'create' | 'edit';

type AudioSelection = {
  assetId: string;
  filename: string;
  durationSec: number | null;
  sizeBytes: number;
  mimeType: string;
  /**
   * 140 normalised peaks for the real `<Waveform>` silhouette.
   * `null` when the worker failed at upload or this is a pre-
   * existing audio reference (edit-mode prefill — we don't re-run
   * the worker on existing assets).
   */
  peaks: number[] | null;
} | null;

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

const NO_ALBUM = '__none__';

type FormValues = {
  slug: string;
  title: string;
  albumId: string;
  durationSec: number | null;
  audio: AudioSelection;
  coverAssetId: string | null;
  visibility: 'public' | 'private';
};

const empty: FormValues = {
  slug: '',
  title: '',
  albumId: NO_ALBUM,
  durationSec: null,
  audio: null,
  coverAssetId: null,
  visibility: 'public',
};

function trackToFormValues(track: TrackRow): FormValues {
  return {
    slug: track.slug,
    title: track.title,
    albumId: track.albumId ?? NO_ALBUM,
    durationSec: track.durationSec,
    audio: track.audioAssetId
      ? {
          assetId: track.audioAssetId,
          filename: 'Existing audio',
          durationSec: track.durationSec,
          sizeBytes: 0,
          mimeType: '',
          peaks: null,
        }
      : null,
    coverAssetId: track.coverAssetId ?? null,
    visibility: track.visibility,
  };
}

export function TrackEditorDialog({
  mode,
  track,
  defaultAlbumId,
  albums,
  open,
  onOpenChange,
  orpc,
}: {
  mode: Mode;
  track: TrackRow | null;
  defaultAlbumId?: string | null;
  albums: AlbumRow[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orpc: TrackStreamClient;
}) {
  const qc = useQueryClient();
  const [values, setValues] = useState<FormValues>(empty);
  const [error, setError] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(mode === 'edit');

  useEffect(() => {
    if (open) {
      const seed = track
        ? trackToFormValues(track)
        : { ...empty, albumId: defaultAlbumId ?? NO_ALBUM };
      setValues(seed);
      setError(null);
      setSlugTouched(mode === 'edit');
    }
  }, [open, track, defaultAlbumId, mode]);

  const create = useMutation({
    mutationFn: (
      input: Parameters<TrackStreamClient['modules']['stream']['trackCreate']>[0],
    ) => orpc.modules.stream.trackCreate(input),
  });
  const update = useMutation({
    mutationFn: (
      input: Parameters<TrackStreamClient['modules']['stream']['trackUpdate']>[0],
    ) => orpc.modules.stream.trackUpdate(input),
  });

  const submitting = create.isPending || update.isPending;
  const patch = (next: Partial<FormValues>) =>
    setValues((v) => ({ ...v, ...next }));

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const albumId = values.albumId === NO_ALBUM ? undefined : values.albumId;
      const audioAssetId = values.audio?.assetId;
      const probedDuration = values.audio?.durationSec ?? null;
      // The probed duration from the picker is authoritative for
      // newly uploaded audio. For untouched edits the form's
      // `durationSec` field carries the existing value.
      const durationSec =
        probedDuration !== null
          ? probedDuration
          : values.durationSec !== null
            ? values.durationSec
            : undefined;

      // Peaks come from a fresh upload only — edit-mode prefill
      // sets `peaks: null` and we leave the existing column alone
      // (omit from the update payload to avoid wiping good data).
      const peaks = values.audio?.peaks ?? undefined;

      const payload = {
        slug: values.slug,
        title: values.title,
        albumId,
        audioAssetId,
        coverAssetId: values.coverAssetId ?? undefined,
        durationSec,
        peaks,
        visibility: values.visibility,
      };
      if (mode === 'create') {
        await create.mutateAsync(payload);
        toast.success(`Track "${values.title}" created`);
      } else if (track) {
        await update.mutateAsync({ id: track.id, ...payload });
        toast.success(`Track "${values.title}" updated`);
      }
      void qc.invalidateQueries({ queryKey: TRACKS_KEY });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <DialogDrawer drawerDesktop open={open} onOpenChange={onOpenChange}>
      <DialogDrawerContent>
        <DialogDrawerHeader>
          <DialogDrawerTitle>
            {mode === 'create' ? 'New track' : `Edit ${track?.title ?? ''}`}
          </DialogDrawerTitle>
          <DialogDrawerDescription>
            {mode === 'create'
              ? 'Upload audio and assign to an album, or save as a single.'
              : 'Replace audio, change album, or update metadata.'}
          </DialogDrawerDescription>
        </DialogDrawerHeader>

        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          <div className="flex flex-col gap-2">
            <Label htmlFor="track-title">Title</Label>
            <Input
              id="track-title"
              value={values.title}
              onChange={(e) => {
                const t = e.target.value;
                if (!slugTouched) {
                  patch({ title: t, slug: slugify(t) });
                } else {
                  patch({ title: t });
                }
              }}
              required
              maxLength={200}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="track-slug">URL slug</Label>
            <Input
              id="track-slug"
              value={values.slug}
              onChange={(e) => {
                setSlugTouched(true);
                patch({ slug: e.target.value });
              }}
              required
              maxLength={80}
              pattern="^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$"
              placeholder="silver-thread"
            />
            <p className="text-muted-foreground text-xs">
              Used for the public URL: /music/tracks/{values.slug || '…'}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="track-album">Album</Label>
            <Select
              value={values.albumId}
              onValueChange={(v) => patch({ albumId: v })}
            >
              <SelectTrigger id="track-album">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_ALBUM}>Single (no album)</SelectItem>
                {albums.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Audio file</Label>
            <AudioAssetPicker
              selection={values.audio}
              onChange={(next) => {
                patch({
                  audio: next,
                  // Pull the picker's probed duration into the form
                  // so the saved row carries it.
                  durationSec: next?.durationSec ?? values.durationSec,
                });
              }}
              orpcClient={orpc}
            />
            <p className="text-muted-foreground text-xs">
              MP3, M4A, AAC, WAV, FLAC, OGG, WebM. Max 150 MB. Stored
              privately and served via short-lived signed URLs.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="track-duration">Duration (seconds, optional override)</Label>
            <Input
              id="track-duration"
              type="number"
              min={1}
              max={99_999}
              value={values.durationSec ?? ''}
              onChange={(e) =>
                patch({
                  durationSec: e.target.value === '' ? null : Number(e.target.value),
                })
              }
              placeholder="auto-filled from upload"
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label>Cover artwork (optional, falls back to album cover)</Label>
            <AssetPicker
              assetId={values.coverAssetId}
              onChange={(id) => patch({ coverAssetId: id })}
              orpcClient={orpc}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label>Visibility</Label>
            <RadioGroup
              value={values.visibility}
              onValueChange={(v) =>
                patch({ visibility: v as 'public' | 'private' })
              }
              className="gap-2"
            >
              <label className="border-border flex cursor-pointer items-start gap-2 rounded-md border p-3">
                <RadioGroupItem value="public" id="track-vis-public" className="mt-0.5" />
                <div className="flex flex-col">
                  <span className="text-sm font-medium">Public</span>
                  <span className="text-muted-foreground text-xs">
                    Listed in the catalog. Audio served via 24h signed URLs.
                  </span>
                </div>
              </label>
              <label className="border-border flex cursor-pointer items-start gap-2 rounded-md border p-3">
                <RadioGroupItem
                  value="private"
                  id="track-vis-private"
                  className="mt-0.5"
                />
                <div className="flex flex-col">
                  <span className="text-sm font-medium">Private</span>
                  <span className="text-muted-foreground text-xs">
                    Hidden from the catalog. Share via per-track share links.
                  </span>
                </div>
              </label>
            </RadioGroup>
          </div>

          {error ? (
            <p className="text-destructive text-sm">{error}</p>
          ) : null}

          <DialogDrawerFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? 'Saving…'
                : mode === 'create'
                  ? 'Create track'
                  : 'Save changes'}
            </Button>
          </DialogDrawerFooter>
        </form>
      </DialogDrawerContent>
    </DialogDrawer>
  );
}
