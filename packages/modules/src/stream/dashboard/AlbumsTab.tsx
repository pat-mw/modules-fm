'use client';

import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';

import type { AlbumRow, TrackRow } from '../server/types';
import { AlbumEditor } from './AlbumEditor';

/**
 * Albums list + per-album edit drawer.
 *
 * Edits write back to the local state via the supplied setters. No
 * server hop. Each row carries a delete + an edit affordance. New-
 * album button opens the same editor in "create" mode (empty seed).
 */
export function AlbumsTab({
  albums,
  tracks,
  onAlbumsChange,
  onTracksChange,
  onMutated,
}: {
  albums: AlbumRow[];
  tracks: TrackRow[];
  onAlbumsChange: (next: AlbumRow[]) => void;
  onTracksChange: (next: TrackRow[]) => void;
  onMutated: () => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const editing = editingId
    ? (albums.find((a) => a.id === editingId) ?? null)
    : null;
  const editingTracks = editing
    ? tracks.filter((t) => t.albumId === editing.id)
    : [];

  const onDelete = (id: string) => {
    if (
      !confirm('Remove this album? Tracks will be marked standalone (mocked).')
    )
      return;
    onAlbumsChange(albums.filter((a) => a.id !== id));
    onTracksChange(
      tracks.map((t) => (t.albumId === id ? { ...t, albumId: null } : t)),
    );
    onMutated();
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">{albums.length} albums</h3>
        <Button
          size="sm"
          onClick={() => {
            setCreating(true);
            setEditingId(null);
          }}
        >
          <Plus className="mr-1 size-4" />
          New album
        </Button>
      </div>

      {albums.length === 0 ? (
        <p className="text-muted-foreground text-sm">No albums yet.</p>
      ) : (
        <ul className="border-border/60 divide-border/50 rounded-md border divide-y">
          {albums.map((a) => {
            const albumTrackCount = tracks.filter(
              (t) => t.albumId === a.id,
            ).length;
            return (
              <li
                key={a.id}
                className="flex items-center gap-3 px-3 py-2"
                data-album-row={a.id}
              >
                {a.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={a.coverUrl}
                    alt=""
                    className="size-10 shrink-0 rounded object-cover"
                  />
                ) : (
                  <div className="bg-muted size-10 shrink-0 rounded" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{a.title}</div>
                  <div className="text-muted-foreground text-xs">
                    {a.releaseDate} · {albumTrackCount} tracks
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setEditingId(a.id);
                    setCreating(false);
                  }}
                  aria-label={`Edit ${a.title}`}
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onDelete(a.id)}
                  aria-label={`Delete ${a.title}`}
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      {(editing || creating) && (
        <AlbumEditor
          mode={creating ? 'create' : 'edit'}
          album={editing}
          tracks={editingTracks}
          onSave={(nextAlbum, nextTracks) => {
            if (creating) {
              onAlbumsChange([nextAlbum, ...albums]);
              onTracksChange([
                ...tracks,
                ...nextTracks.map((t) => ({ ...t, albumId: nextAlbum.id })),
              ]);
              setCreating(false);
            } else if (editing) {
              onAlbumsChange(
                albums.map((a) => (a.id === editing.id ? nextAlbum : a)),
              );
              // Replace tracks for this album with the edited list,
              // preserving non-album tracks unchanged.
              onTracksChange([
                ...tracks.filter((t) => t.albumId !== editing.id),
                ...nextTracks.map((t) => ({ ...t, albumId: editing.id })),
              ]);
              setEditingId(null);
            }
            onMutated();
          }}
          onCancel={() => {
            setEditingId(null);
            setCreating(false);
          }}
        />
      )}
    </div>
  );
}
