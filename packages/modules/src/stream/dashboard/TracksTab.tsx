'use client';

import { Trash2 } from 'lucide-react';

import { Button } from '@modules-fm/ui/components/button';
import { Input } from '@modules-fm/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@modules-fm/ui/components/select';

import type { AlbumRow, TrackRow } from '../server/types';

/**
 * Flat list of every track. Edit title + album-association in-place,
 * delete via the trash icon. New-track creation lives inside the
 * AlbumEditor (where it slots into a known album); standalone-track
 * creation is a slice H follow-up — see Decisions in update_06.
 */
export function TracksTab({
  tracks,
  albums,
  onTracksChange,
  onMutated,
}: {
  tracks: TrackRow[];
  albums: AlbumRow[];
  onTracksChange: (next: TrackRow[]) => void;
  onMutated: () => void;
}) {
  const onPatch = (id: string, p: Partial<TrackRow>) => {
    onTracksChange(tracks.map((t) => (t.id === id ? { ...t, ...p } : t)));
    onMutated();
  };
  const onDelete = (id: string) => {
    if (!confirm('Delete this track? (mocked)')) return;
    onTracksChange(tracks.filter((t) => t.id !== id));
    onMutated();
  };

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-medium">{tracks.length} tracks</h3>
      {tracks.length === 0 ? (
        <p className="text-muted-foreground text-sm">No tracks yet.</p>
      ) : (
        <ul className="border-border/60 divide-border/50 rounded-md border divide-y">
          {tracks.map((t) => (
            <li
              key={t.id}
              className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center"
              data-track-row={t.id}
            >
              <Input
                value={t.title}
                onChange={(e) => onPatch(t.id, { title: e.target.value })}
                className="flex-1"
              />
              <Select
                value={t.albumId ?? '__none__'}
                onValueChange={(v) =>
                  onPatch(t.id, { albumId: v === '__none__' ? null : v })
                }
              >
                <SelectTrigger className="sm:w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">
                    Standalone (no album)
                  </SelectItem>
                  {albums.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onDelete(t.id)}
                aria-label={`Delete ${t.title}`}
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-muted-foreground text-xs">
        Add new tracks from inside an album (Albums tab → Edit album).
        Standalone-track creation + audio upload land in slice G.
      </p>
    </div>
  );
}
