'use client';

import { useEffect, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Trash2 } from 'lucide-react';
import { nanoid } from 'nanoid';

import { Button } from '@modules-fm/ui/components/button';
import {
  DialogDrawer,
  DialogDrawerContent,
  DialogDrawerFooter,
  DialogDrawerHeader,
  DialogDrawerTitle,
} from '@modules-fm/ui/components/dialog-drawer';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';
import { Textarea } from '@modules-fm/ui/components/textarea';

import type { AlbumRow, TrackRow } from '../server/types';

/**
 * Edit-or-create drawer for one album. Handles album-level fields
 * (title, slug, release date, genre, description, cover URL,
 * external links) and a sortable list of tracks belonging to this
 * album.
 *
 * Saves are pure function calls — `onSave(album, tracks)` — so the
 * parent decides whether the result lands in local state, server,
 * or an in-memory mock. Slice E parents this with local-only state.
 */
export function AlbumEditor({
  mode,
  album,
  tracks,
  onSave,
  onCancel,
}: {
  mode: 'create' | 'edit';
  album: AlbumRow | null;
  tracks: TrackRow[];
  onSave: (album: AlbumRow, tracks: TrackRow[]) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<AlbumRow>(() =>
    album
      ? { ...album }
      : {
          id: `alb_${nanoid(8)}`,
          slug: '',
          title: '',
          releaseDate: new Date().toISOString().slice(0, 10),
          genre: null,
          coverUrl: null,
          description: null,
          externalLinks: null,
          accent: '#22d3a3',
        },
  );
  const [trackDraft, setTrackDraft] = useState<TrackRow[]>(() =>
    [...tracks].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
  );

  // Reset on album change (different row clicked).
  useEffect(() => {
    setDraft(
      album
        ? { ...album }
        : {
            id: `alb_${nanoid(8)}`,
            slug: '',
            title: '',
            releaseDate: new Date().toISOString().slice(0, 10),
            genre: null,
            coverUrl: null,
            description: null,
            externalLinks: null,
            accent: '#22d3a3',
          },
    );
    setTrackDraft(
      [...tracks].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
    );
  }, [album, tracks]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const oldIdx = trackDraft.findIndex((t) => t.id === e.active.id);
    const newIdx = trackDraft.findIndex((t) => t.id === e.over!.id);
    if (oldIdx < 0 || newIdx < 0) return;
    setTrackDraft(arrayMove(trackDraft, oldIdx, newIdx));
  };

  const removeTrack = (id: string) =>
    setTrackDraft(trackDraft.filter((t) => t.id !== id));

  const addTrack = () => {
    const next: TrackRow = {
      id: `trk_${nanoid(8)}`,
      slug: '',
      albumId: draft.id,
      title: 'New track',
      durationSec: null,
      audioUrl: '',
      coverUrl: draft.coverUrl,
      position: trackDraft.length + 1,
      accent: draft.accent ?? null,
    };
    setTrackDraft([...trackDraft, next]);
  };

  const onSubmit = () => {
    // Re-stamp positions from the drag-reordered draft.
    const stamped = trackDraft.map((t, i) => ({ ...t, position: i + 1 }));
    onSave(draft, stamped);
  };

  return (
    <DialogDrawer open onOpenChange={(o) => (!o ? onCancel() : undefined)}>
      <DialogDrawerContent className="sm:max-w-2xl">
        <DialogDrawerHeader>
          <DialogDrawerTitle>
            {mode === 'create' ? 'New album' : `Edit ${album?.title ?? ''}`}
          </DialogDrawerTitle>
        </DialogDrawerHeader>

        <div className="flex flex-1 flex-col gap-4 px-6">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor="album-title">Title</Label>
              <Input
                id="album-title"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="album-slug">Slug</Label>
              <Input
                id="album-slug"
                value={draft.slug}
                onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                placeholder="midnight-static"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="album-release">Release date</Label>
              <Input
                id="album-release"
                type="date"
                value={draft.releaseDate}
                onChange={(e) =>
                  setDraft({ ...draft, releaseDate: e.target.value })
                }
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="album-genre">Genre</Label>
              <Input
                id="album-genre"
                value={draft.genre ?? ''}
                onChange={(e) =>
                  setDraft({ ...draft, genre: e.target.value || null })
                }
                placeholder="electronic, indie folk, …"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="album-cover">Cover image URL</Label>
            <Input
              id="album-cover"
              value={draft.coverUrl ?? ''}
              onChange={(e) =>
                setDraft({ ...draft, coverUrl: e.target.value || null })
              }
              placeholder="https://…"
            />
            <p className="text-muted-foreground text-xs">
              Slice G replaces with an in-app uploader (audio + image).
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="album-description">Description</Label>
            <Textarea
              id="album-description"
              value={draft.description ?? ''}
              onChange={(e) =>
                setDraft({ ...draft, description: e.target.value || null })
              }
              rows={3}
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label>Tracks ({trackDraft.length})</Label>
              <Button size="sm" variant="outline" onClick={addTrack}>
                + Add track
              </Button>
            </div>
            {trackDraft.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No tracks yet — add one to get started.
              </p>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={onDragEnd}
              >
                <SortableContext
                  items={trackDraft.map((t) => t.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <ul className="border-border/60 divide-border/50 rounded-md border divide-y">
                    {trackDraft.map((t, i) => (
                      <SortableTrackRow
                        key={t.id}
                        index={i}
                        track={t}
                        onChange={(next) =>
                          setTrackDraft(
                            trackDraft.map((x) => (x.id === t.id ? next : x)),
                          )
                        }
                        onRemove={() => removeTrack(t.id)}
                      />
                    ))}
                  </ul>
                </SortableContext>
              </DndContext>
            )}
          </div>
        </div>

        <DialogDrawerFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onSubmit}>Save</Button>
        </DialogDrawerFooter>
      </DialogDrawerContent>
    </DialogDrawer>
  );
}

function SortableTrackRow({
  index,
  track,
  onChange,
  onRemove,
}: {
  index: number;
  track: TrackRow;
  onChange: (next: TrackRow) => void;
  onRemove: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: track.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  } as const;

  return (
    <li
      ref={setNodeRef}
      style={style}
      className="flex items-center gap-2 px-2 py-2"
    >
      <button
        type="button"
        className="text-muted-foreground hover:text-foreground cursor-grab"
        aria-label="Drag to reorder"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-4" />
      </button>
      <span className="text-muted-foreground w-6 text-right font-mono text-xs">
        {String(index + 1).padStart(2, '0')}
      </span>
      <Input
        value={track.title}
        onChange={(e) => onChange({ ...track, title: e.target.value })}
        className="flex-1"
      />
      <Input
        type="number"
        value={track.durationSec ?? 0}
        onChange={(e) =>
          onChange({
            ...track,
            durationSec: Number(e.target.value) || null,
          })
        }
        className="w-20"
        title="Duration in seconds"
      />
      <Button
        variant="ghost"
        size="icon"
        onClick={onRemove}
        aria-label="Remove track"
      >
        <Trash2 className="size-4" />
      </Button>
    </li>
  );
}
