'use client';

import { useEffect, useState } from 'react';
import type { RouterClient } from '@orpc/server';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import {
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
import { Textarea } from '@modules-fm/ui/components/textarea';

import type { streamRouter } from '../server/orpc';
import type { AlbumRow } from '../server/types';
import { AlbumTracksSection } from './AlbumTracksSection';

/**
 * Album create / edit drawer for the stream dashboard.
 *
 * Wires directly to `streamRouter.albumCreate` / `albumUpdate`.
 * Uses `<DialogDrawer drawerDesktop>` so the (medium-tall) form
 * scrolls inside a 92dvh-capped pane on every viewport instead of
 * overflowing a centered desktop dialog.
 *
 * Slug auto-derives from title until the user manually edits it
 * (`slugTouched` latch). On edit-mode mount the latch starts true
 * so a saved slug isn't clobbered by a re-render.
 *
 * Cover artwork uses `<AssetPicker>` against the existing public
 * `tenant-assets` bucket — same image-only flow as `shows`. Audio
 * isn't part of an album row; tracks attach audio individually via
 * `<TrackEditorDialog>`.
 */

/**
 * The album editor needs `albumCreate` / `albumUpdate` for itself.
 * It also re-exposes the wider stream client to the nested
 * `<AlbumTracksSection>` (which uses `albums`, `tracksAll`,
 * `trackRemove`, `tracksReorder`) and to `<TrackEditorDialog>`
 * (which uses `trackCreate`, `trackUpdate` plus the asset pickers).
 *
 * Composing the union here keeps the call site in Manager.tsx
 * single-cast (its `StreamClient` already structurally satisfies
 * this).
 */
type AlbumStreamClient = RouterClient<{
  modules: {
    stream: {
      albums: typeof streamRouter.albums;
      tracksAll: typeof streamRouter.tracksAll;
      albumCreate: typeof streamRouter.albumCreate;
      albumUpdate: typeof streamRouter.albumUpdate;
      trackCreate: typeof streamRouter.trackCreate;
      trackUpdate: typeof streamRouter.trackUpdate;
      trackRemove: typeof streamRouter.trackRemove;
      tracksReorder: typeof streamRouter.tracksReorder;
      shareLinks: {
        create: typeof streamRouter.shareLinks.create;
      };
    };
  };
}> &
  AssetPickerOrpc &
  AudioAssetPickerOrpc;

const ALBUMS_KEY = ['stream', 'manager', 'albums'];
const TRACKS_KEY = ['stream', 'manager', 'tracks'];

type Mode = 'create' | 'edit';

/**
 * Slugify a title heuristically — lowercase, drop non-alnum/dash,
 * collapse hyphens. Same shape as `shows/dashboard/Manager.tsx`.
 */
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

type FormValues = {
  slug: string;
  title: string;
  releaseDate: string;
  genre: string;
  description: string;
  accent: string;
  coverAssetId: string | null;
  visibility: 'public' | 'private';
};

const empty: FormValues = {
  slug: '',
  title: '',
  releaseDate: '',
  genre: '',
  description: '',
  accent: '#888888',
  coverAssetId: null,
  visibility: 'public',
};

function albumToFormValues(
  album: AlbumRow & { coverAssetId?: string | null; visibility?: 'public' | 'private' },
): FormValues {
  return {
    slug: album.slug,
    title: album.title,
    releaseDate: album.releaseDate ?? '',
    genre: album.genre ?? '',
    description: album.description ?? '',
    accent: album.accent ?? '#888888',
    coverAssetId: album.coverAssetId ?? null,
    visibility: album.visibility ?? 'public',
  };
}

export function AlbumEditorDialog({
  mode,
  album,
  open,
  onOpenChange,
  orpc,
  tenantHostUrl,
}: {
  mode: Mode;
  /**
   * The album being edited. The `coverAssetId` and `visibility`
   * fields aren't on the public `AlbumRow` DTO yet — Manager.tsx
   * passes the raw row when available so the editor can prefill
   * them.
   */
  album: (AlbumRow & {
    coverAssetId?: string | null;
    visibility?: 'public' | 'private';
  }) | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orpc: AlbumStreamClient;
  /**
   * Threaded through to `<AlbumTracksSection>` so per-track share
   * dialogs (opened from inside the album drawer) emit fully-
   * qualified URLs. `null` falls back to a path-only share URL —
   * still useful when pasted onto a tenant URL manually.
   */
  tenantHostUrl: string | null;
}) {
  const qc = useQueryClient();
  const [values, setValues] = useState<FormValues>(empty);
  const [error, setError] = useState<string | null>(null);
  // In edit mode, the saved slug is authoritative — start the latch
  // true so typing the title doesn't overwrite it.
  const [slugTouched, setSlugTouched] = useState(mode === 'edit');
  // In create mode, hold the new album id after Create succeeds so
  // the drawer flips to "edit" in place — the tracks section appears
  // and subsequent saves run an update against this id. Cleared
  // when the drawer closes so the next "+ New album" starts fresh.
  const [createdAlbumId, setCreatedAlbumId] = useState<string | null>(null);
  const editingId = mode === 'edit' ? album?.id ?? null : createdAlbumId;
  const effectiveMode: Mode = editingId ? 'edit' : 'create';

  useEffect(() => {
    if (open) {
      setValues(album ? albumToFormValues(album) : empty);
      setError(null);
      setSlugTouched(mode === 'edit');
      setCreatedAlbumId(null);
    }
  }, [open, album, mode]);

  const create = useMutation({
    mutationFn: (
      input: Parameters<AlbumStreamClient['modules']['stream']['albumCreate']>[0],
    ) => orpc.modules.stream.albumCreate(input),
  });
  const update = useMutation({
    mutationFn: (
      input: Parameters<AlbumStreamClient['modules']['stream']['albumUpdate']>[0],
    ) => orpc.modules.stream.albumUpdate(input),
  });

  const submitting = create.isPending || update.isPending;

  const patch = (next: Partial<FormValues>) =>
    setValues((v) => ({ ...v, ...next }));

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const payload = {
        slug: values.slug,
        title: values.title,
        releaseDate: values.releaseDate || undefined,
        genre: values.genre || undefined,
        description: values.description || undefined,
        accent: values.accent,
        coverAssetId: values.coverAssetId ?? undefined,
        visibility: values.visibility,
      };
      if (effectiveMode === 'create') {
        const row = await create.mutateAsync(payload);
        toast.success(`Album "${values.title}" created — add tracks below.`);
        // Don't close: hold the new id so the drawer flips to edit
        // mode in-place and reveals the tracks section.
        setCreatedAlbumId(row?.id ?? null);
        void qc.invalidateQueries({ queryKey: ALBUMS_KEY });
        void qc.invalidateQueries({ queryKey: TRACKS_KEY });
        return;
      }
      // editingId is non-null whenever effectiveMode === 'edit' — see
      // the derivation above. The conditional reassures TS.
      if (editingId) {
        await update.mutateAsync({ id: editingId, ...payload });
        toast.success(`Album "${values.title}" updated`);
        void qc.invalidateQueries({ queryKey: ALBUMS_KEY });
        void qc.invalidateQueries({ queryKey: TRACKS_KEY });
        onOpenChange(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <DialogDrawer drawerDesktop open={open} onOpenChange={onOpenChange}>
      <DialogDrawerContent>
        <DialogDrawerHeader>
          <DialogDrawerTitle>
            {effectiveMode === 'create'
              ? 'New album'
              : `Edit ${values.title || album?.title || ''}`}
          </DialogDrawerTitle>
          <DialogDrawerDescription>
            {effectiveMode === 'create'
              ? 'Create a release — you can add tracks after saving.'
              : 'Edit album metadata and manage its tracks below.'}
          </DialogDrawerDescription>
        </DialogDrawerHeader>

        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          <div className="flex flex-col gap-2">
            <Label htmlFor="album-title">Title</Label>
            <Input
              id="album-title"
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
              placeholder="Midnight Static"
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="album-slug">URL slug</Label>
            <Input
              id="album-slug"
              value={values.slug}
              onChange={(e) => {
                setSlugTouched(true);
                patch({ slug: e.target.value });
              }}
              required
              maxLength={80}
              pattern="^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$"
              placeholder="midnight-static"
            />
            <p className="text-muted-foreground text-xs">
              Used for the public URL: /music/albums/{values.slug || '…'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="album-release">Release date (optional)</Label>
              <Input
                id="album-release"
                type="date"
                value={values.releaseDate}
                onChange={(e) => patch({ releaseDate: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="album-genre">Genre (optional)</Label>
              <Input
                id="album-genre"
                value={values.genre}
                onChange={(e) => patch({ genre: e.target.value })}
                maxLength={80}
                placeholder="electronic, indie folk, …"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="album-accent">Accent colour</Label>
            <div className="flex items-center gap-2">
              <input
                id="album-accent"
                type="color"
                value={values.accent}
                onChange={(e) => patch({ accent: e.target.value })}
                className="border-border h-10 w-14 cursor-pointer rounded-md border bg-transparent p-1"
                aria-label="Accent colour swatch"
              />
              <Input
                value={values.accent}
                onChange={(e) => patch({ accent: e.target.value })}
                pattern="^#[0-9a-fA-F]{6}$"
                placeholder="#22d3a3"
                className="font-mono"
                maxLength={7}
              />
            </div>
            <p className="text-muted-foreground text-xs">
              Drives waveform glow + AlbumCard gradients. 6-digit hex.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Cover artwork (optional)</Label>
            <AssetPicker
              assetId={values.coverAssetId}
              onChange={(id) => patch({ coverAssetId: id })}
              orpcClient={orpc}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="album-description">Description (markdown, optional)</Label>
            <Textarea
              id="album-description"
              value={values.description}
              onChange={(e) => patch({ description: e.target.value })}
              rows={4}
              maxLength={10_000}
              placeholder="Liner notes, recording context, anything you want listeners to read."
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
                <RadioGroupItem value="public" id="album-vis-public" className="mt-0.5" />
                <div className="flex flex-col">
                  <span className="text-sm font-medium">Public</span>
                  <span className="text-muted-foreground text-xs">
                    Listed in the catalog. Visible at /music/albums/{values.slug || '…'}.
                  </span>
                </div>
              </label>
              <label className="border-border flex cursor-pointer items-start gap-2 rounded-md border p-3">
                <RadioGroupItem
                  value="private"
                  id="album-vis-private"
                  className="mt-0.5"
                />
                <div className="flex flex-col">
                  <span className="text-sm font-medium">Private</span>
                  <span className="text-muted-foreground text-xs">
                    Hidden from the catalog. Share via per-album share links.
                  </span>
                </div>
              </label>
            </RadioGroup>
          </div>

          {error ? (
            <p className="text-destructive text-sm">{error}</p>
          ) : null}

          {/*
           * Tracks section. Only meaningful once we have an album id
           * to attach tracks to — i.e. edit mode (existing album)
           * or create mode after the first save (`createdAlbumId`).
           * Until then, render a placeholder so the user knows where
           * the manager will appear once the album is saved.
           */}
          {editingId ? (
            <AlbumTracksSection
              albumId={editingId}
              orpc={orpc}
              tenantHostUrl={tenantHostUrl}
            />
          ) : (
            <div className="border-border/60 bg-muted/30 flex flex-col gap-1 rounded-md border border-dashed p-4 text-center">
              <p className="text-sm font-medium">Tracks</p>
              <p className="text-muted-foreground text-xs">
                Save the album to start adding tracks here.
              </p>
            </div>
          )}

          <DialogDrawerFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {editingId ? 'Done' : 'Cancel'}
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? 'Saving…'
                : effectiveMode === 'create'
                  ? 'Create album'
                  : 'Save changes'}
            </Button>
          </DialogDrawerFooter>
        </form>
      </DialogDrawerContent>
    </DialogDrawer>
  );
}
