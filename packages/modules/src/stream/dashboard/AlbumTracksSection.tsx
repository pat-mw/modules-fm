'use client';

import { useEffect, useState } from 'react';
import type { RouterClient } from '@orpc/server';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Link as LinkIcon,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@modules-fm/ui/components/alert-dialog';
import { Badge } from '@modules-fm/ui/components/badge';
import { Button } from '@modules-fm/ui/components/button';
import {
  SortableDragHandle,
  SortableItem,
  SortableList,
} from '@modules-fm/ui/components/sortable-list';

import type { streamRouter } from '../server/orpc';
import type { AlbumRow, TrackRow } from '../server/types';
import { AddTrackDrawer } from './AddTrackDrawer';
import {
  CreateShareLinkDialog,
  type ShareTarget,
} from './CreateShareLinkDialog';
import { TrackEditorDialog } from './TrackEditorDialog';

/**
 * In-album track manager. Mounted inside `<AlbumEditorDialog>` so an
 * artist can add / reorder / edit tracks without leaving the album
 * drawer (the previous flow forced a tab switch + dropdown pick).
 *
 * Self-contained: fetches its own `tracksAll` + `albums` queries
 * (sharing query keys with `<StreamManager>` so mutations on either
 * surface invalidate the other). Renders a sortable list of tracks
 * for `albumId`, plus a `+ Add track` button that opens a nested
 * `<TrackEditorDialog>` over the album drawer.
 *
 * **Vaul gesture guard**: the SortableList sits inside a
 * `<div data-vaul-no-drag>` wrapper so dnd-kit pointer drags don't
 * bubble into the drawer's pull-to-dismiss gesture. Without this,
 * starting a row drag would frequently kick the drawer closed on
 * mobile.
 *
 * Reorder is wired to `streamRouter.tracksReorder` with optimistic
 * local state (cleared on the next refetch). Same shape as
 * `<TracksList>` in Manager.tsx.
 */

type AlbumTracksOrpc = RouterClient<{
  modules: {
    stream: {
      albums: typeof streamRouter.albums;
      tracksAll: typeof streamRouter.tracksAll;
      trackRemove: typeof streamRouter.trackRemove;
      tracksReorder: typeof streamRouter.tracksReorder;
    };
  };
}>;

const ALBUMS_KEY = ['stream', 'manager', 'albums'];
const TRACKS_KEY = ['stream', 'manager', 'tracks'];

export function AlbumTracksSection({
  albumId,
  orpc,
  tenantHostUrl,
}: {
  albumId: string;
  /**
   * Caller must pass an orpc client with the stream procedures *and*
   * the asset procedures (TrackEditorDialog needs `assets.signUpload`
   * etc.). Manager.tsx's `StreamClient` already has both; the
   * structural shape we list here is the minimum the section uses
   * directly. The nested `<TrackEditorDialog>` re-asserts its own
   * shape, so passing a wider client is fine.
   */
  orpc: AlbumTracksOrpc &
    React.ComponentProps<typeof TrackEditorDialog>['orpc'] &
    React.ComponentProps<typeof CreateShareLinkDialog>['orpc'];
  /**
   * Tenant public host (resolved at the Manager top-level) used so
   * per-track share links emit fully-qualified URLs.
   */
  tenantHostUrl: string | null;
}) {
  const qc = useQueryClient();

  const tracksQuery = useQuery({
    queryKey: TRACKS_KEY,
    queryFn: () => orpc.modules.stream.tracksAll(),
  });
  const albumsQuery = useQuery({
    queryKey: ALBUMS_KEY,
    queryFn: () => orpc.modules.stream.albums(),
  });

  // `addOpen` toggles the picker drawer (catalog list + upload CTA);
  // the editor itself opens from inside that drawer when the user
  // taps "Upload new track".
  const [addOpen, setAddOpen] = useState(false);
  const [editingTrack, setEditingTrack] = useState<TrackRow | null>(null);
  const [deletingTrack, setDeletingTrack] = useState<TrackRow | null>(null);
  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null);

  // Local optimistic order, cleared once the server refetch lands.
  const [optimistic, setOptimistic] = useState<string[] | null>(null);
  useEffect(() => {
    if (!tracksQuery.isFetching) setOptimistic(null);
  }, [tracksQuery.data, tracksQuery.isFetching]);

  const remove = useMutation({
    mutationFn: (id: string) => orpc.modules.stream.trackRemove({ id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: TRACKS_KEY }),
  });
  const reorder = useMutation({
    mutationFn: (ids: string[]) =>
      orpc.modules.stream.tracksReorder({ albumId, ids }),
    onError: () => {
      setOptimistic(null);
      toast.error('Reorder failed');
      void qc.invalidateQueries({ queryKey: TRACKS_KEY });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: TRACKS_KEY }),
  });

  const all = tracksQuery.data ?? [];
  const tracks = all
    .filter((t) => t.albumId === albumId)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const ordered = optimistic
    ? optimistic
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is TrackRow => Boolean(t))
    : tracks;

  return (
    <div className="border-border/60 bg-muted/30 flex flex-col gap-3 rounded-md border p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 className="text-sm font-medium">Tracks in this album</h4>
          <p className="text-muted-foreground text-xs">
            {tracksQuery.isLoading
              ? 'Loading…'
              : ordered.length === 0
                ? 'No tracks yet — add one below.'
                : `${ordered.length} track${ordered.length === 1 ? '' : 's'} · drag to reorder.`}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setAddOpen(true)}
          className="w-full sm:w-auto"
        >
          <Plus className="mr-1 size-3" /> Add track
        </Button>
      </div>

      {tracksQuery.isLoading ? (
        <div className="text-muted-foreground flex h-16 items-center justify-center text-sm">
          <Loader2 className="mr-2 size-4 animate-spin" /> Loading…
        </div>
      ) : ordered.length === 0 ? null : (
        // `data-vaul-no-drag` opts the entire sortable subtree out of
        // vaul's drawer-pull gesture, so dragging a row to reorder
        // doesn't accidentally dismiss the album drawer on mobile.
        <div data-vaul-no-drag>
          <SortableList
            items={ordered}
            onChange={(next) => {
              const ids = next.map((t) => t.id);
              setOptimistic(ids);
              reorder.mutate(ids);
            }}
            className="border-border/60 divide-border/50 bg-card overflow-hidden rounded-md border divide-y"
            renderItem={(track) => (
              <SortableItem
                id={track.id}
                className="hover:bg-accent/30 flex flex-col gap-2 px-2 py-2 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <SortableDragHandle />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">
                      {track.title}
                    </span>
                    <span className="text-muted-foreground truncate text-xs">
                      {track.audioAssetId ? (
                        track.durationSec != null
                          ? formatDuration(track.durationSec)
                          : 'audio uploaded'
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">
                          no audio uploaded
                        </span>
                      )}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-1 pl-7 sm:pl-0">
                  <Badge
                    variant={
                      track.visibility === 'public' ? 'default' : 'secondary'
                    }
                    className="text-[10px]"
                  >
                    {track.visibility}
                  </Badge>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() =>
                      setShareTarget({
                        kind: 'track',
                        id: track.id,
                        label: track.title,
                      })
                    }
                    aria-label={`Share ${track.title}`}
                  >
                    <LinkIcon className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => setEditingTrack(track)}
                    aria-label={`Edit ${track.title}`}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => setDeletingTrack(track)}
                    aria-label={`Delete ${track.title}`}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </SortableItem>
            )}
          />
        </div>
      )}

      {/*
       * Add-track flow: drawer lists the catalog with an "Upload new
       * track" CTA. Picking a catalog row re-parents the track to
       * this album; the upload CTA opens a stacked TrackEditorDialog.
       */}
      <AddTrackDrawer
        open={addOpen}
        onOpenChange={setAddOpen}
        albumId={albumId}
        albums={albumsQuery.data ?? []}
        orpc={orpc}
      />
      {/* Nested track edit (per-row pencil). */}
      <TrackEditorDialog
        mode="edit"
        track={editingTrack}
        albums={albumsQuery.data ?? []}
        open={editingTrack !== null}
        onOpenChange={(o) => {
          if (!o) setEditingTrack(null);
        }}
        orpc={orpc}
      />

      {shareTarget ? (
        <CreateShareLinkDialog
          orpc={orpc}
          target={shareTarget}
          tenantHostUrl={tenantHostUrl}
          onClose={() => setShareTarget(null)}
        />
      ) : null}

      <AlertDialog
        open={deletingTrack !== null}
        onOpenChange={(o) => {
          if (!o) setDeletingTrack(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this track?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{deletingTrack?.title}&rdquo; will be removed. The audio
              file stays in storage; this only deletes the track row.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deletingTrack) {
                  remove.mutate(deletingTrack.id, {
                    onSuccess: () =>
                      toast.success(`"${deletingTrack.title}" deleted`),
                  });
                  setDeletingTrack(null);
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// Re-export the AlbumRow type so AlbumEditorDialog only has to import
// from this module if it wants to mount the section + know its shape.
export type { AlbumRow };
