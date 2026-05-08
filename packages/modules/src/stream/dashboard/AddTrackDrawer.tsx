'use client';

import { useMemo, useState } from 'react';
import type { RouterClient } from '@orpc/server';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Music, Plus, Upload } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@modules-fm/ui/components/badge';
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

import type { streamRouter } from '../server/orpc';
import type { AlbumRow, TrackRow } from '../server/types';
import { TrackEditorDialog } from './TrackEditorDialog';

/**
 * Two-step "Add track" flow for the album editor:
 *
 *   1. **Pick from catalog** (default) — drawer lists every track in
 *      the tenant that isn't already in this album. Tap a row →
 *      `trackUpdate({ id, albumId })` re-parents the track. Same
 *      mutation backs the Tracks tab, so cache busting is uniform.
 *
 *   2. **Upload new** — secondary CTA opens the existing
 *      `<TrackEditorDialog mode="create">` with the album preselected.
 *      Existing flow unchanged; we just enter through a different
 *      door.
 *
 * Mounted by `<AlbumTracksSection>` instead of opening the editor
 * directly. Most artists already have a library of singles + mixes
 * floating around; this drawer makes "attach an existing track" the
 * fast path and "upload" the explicit choice.
 *
 * Vaul nesting: the editor drawer opens *over* this drawer (and over
 * the album editor that hosts the section), so we have up to three
 * stacked vaul instances. Verified visually; vaul handles z-index
 * automatically.
 */

type AddTrackOrpc = RouterClient<{
  modules: {
    stream: {
      tracksAll: typeof streamRouter.tracksAll;
      trackUpdate: typeof streamRouter.trackUpdate;
    };
  };
}>;

const TRACKS_KEY = ['stream', 'manager', 'tracks'];

export function AddTrackDrawer({
  open,
  onOpenChange,
  albumId,
  albums,
  orpc,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  albumId: string;
  albums: AlbumRow[];
  /**
   * Wider client — the picker calls `tracksAll` + `trackUpdate`, but
   * the embedded `<TrackEditorDialog>` needs the full track-create
   * flow plus asset pickers. Caller (AlbumTracksSection) already
   * holds the wide Manager client, so the cast is structural rather
   * than nominal.
   */
  orpc: AddTrackOrpc & React.ComponentProps<typeof TrackEditorDialog>['orpc'];
}) {
  const qc = useQueryClient();
  const [editorOpen, setEditorOpen] = useState(false);
  const [filter, setFilter] = useState('');

  const tracksQuery = useQuery({
    queryKey: TRACKS_KEY,
    queryFn: () => orpc.modules.stream.tracksAll(),
    enabled: open,
  });

  const attach = useMutation({
    mutationFn: (id: string) =>
      orpc.modules.stream.trackUpdate({ id, albumId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: TRACKS_KEY }),
  });

  const albumById = useMemo(
    () => new Map(albums.map((a) => [a.id, a])),
    [albums],
  );

  const candidates = useMemo(() => {
    const all = tracksQuery.data ?? [];
    const q = filter.trim().toLowerCase();
    return all.filter((t) => {
      if (t.albumId === albumId) return false;
      if (!q) return true;
      const album = t.albumId ? albumById.get(t.albumId)?.title ?? '' : '';
      return (
        t.title.toLowerCase().includes(q) ||
        album.toLowerCase().includes(q)
      );
    });
  }, [tracksQuery.data, filter, albumId, albumById]);

  const handleAttach = (track: TrackRow) => {
    attach.mutate(track.id, {
      onSuccess: () => {
        toast.success(`"${track.title}" added to album`);
        onOpenChange(false);
      },
      onError: (err) => {
        const message = err instanceof Error ? err.message : String(err);
        toast.error(`Failed to add track: ${message}`, { duration: 10_000 });
      },
    });
  };

  return (
    <>
      <DialogDrawer drawerDesktop open={open} onOpenChange={onOpenChange}>
        <DialogDrawerContent>
          <DialogDrawerHeader>
            <DialogDrawerTitle>Add a track</DialogDrawerTitle>
            <DialogDrawerDescription>
              Pick a track from your catalog to add to this album, or
              upload a new one.
            </DialogDrawerDescription>
          </DialogDrawerHeader>

          <div className="flex flex-col gap-3">
            <Button
              type="button"
              onClick={() => setEditorOpen(true)}
              className="w-full"
            >
              <Upload className="mr-1 size-4" /> Upload new track
            </Button>

            <div className="border-border/60 my-1 border-t" />

            <div className="flex flex-col gap-2">
              <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                Or add from your catalog
              </p>
              <Input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Search by title or album…"
              />
            </div>

            {tracksQuery.isLoading ? (
              <div className="text-muted-foreground flex h-24 items-center justify-center text-sm">
                <Loader2 className="mr-2 size-4 animate-spin" /> Loading…
              </div>
            ) : candidates.length === 0 ? (
              <div className="text-muted-foreground border-border/60 flex flex-col items-center gap-1 rounded-md border border-dashed p-6 text-center text-sm">
                <Music className="size-5" />
                {filter
                  ? 'No tracks match your search.'
                  : (tracksQuery.data?.length ?? 0) === 0
                    ? 'No tracks yet. Tap “Upload new track” to add one.'
                    : 'Every track is already in this album.'}
              </div>
            ) : (
              <div className="border-border/60 divide-border/50 max-h-[50vh] overflow-y-auto rounded-md border divide-y">
                {candidates.map((track) => {
                  const currentAlbum = track.albumId
                    ? albumById.get(track.albumId)?.title ?? 'unknown album'
                    : 'Single';
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => handleAttach(track)}
                      disabled={attach.isPending}
                      className="hover:bg-accent/40 flex w-full items-center gap-2 px-3 py-2 text-left disabled:opacity-50"
                    >
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium">
                          {track.title}
                        </span>
                        <span className="text-muted-foreground truncate text-xs">
                          {currentAlbum}
                          {track.audioAssetId
                            ? null
                            : ' · no audio uploaded'}
                        </span>
                      </div>
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        {track.albumId ? 'Move' : 'Add'}
                      </Badge>
                      <Plus className="text-muted-foreground size-4 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <DialogDrawerFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Done
            </Button>
          </DialogDrawerFooter>
        </DialogDrawerContent>
      </DialogDrawer>

      {/*
       * Upload-new-track drawer stacks *over* this selector. We don't
       * auto-close the selector on editor close — the user might want
       * to upload another, or cancel and pick from catalog instead.
       * They tap Done explicitly when finished.
       */}
      <TrackEditorDialog
        mode="create"
        track={null}
        defaultAlbumId={albumId}
        albums={albums}
        open={editorOpen}
        onOpenChange={setEditorOpen}
        orpc={orpc}
      />
    </>
  );
}
