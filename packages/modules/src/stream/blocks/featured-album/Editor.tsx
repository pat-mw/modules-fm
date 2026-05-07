'use client';

import { useQuery } from '@tanstack/react-query';
import type { RouterClient } from '@orpc/server';

import type { BlockEditorProps } from '@modules-fm/module-kit';
import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';
import { Checkbox } from '@modules-fm/ui/components/checkbox';
import { Label } from '@modules-fm/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@modules-fm/ui/components/select';

import type { streamRouter } from '../../server/orpc';
import type { FeaturedAlbumConfig } from './schema';

// Module-authenticated tier — `Host` in the dashboard is the
// platform host, so the public mirror would 404 here. See
// `streamRouter` for the two-tier read model.
type StreamClient = RouterClient<{
  modules: {
    stream: { albums: typeof streamRouter.albums };
  };
}>;

export function FeaturedAlbumEditor({
  config,
  onChange,
}: BlockEditorProps<FeaturedAlbumConfig>) {
  const orpcClient = useModuleOrpc() as StreamClient | null;
  const { data: albums = [] } = useQuery({
    queryKey: ['stream', 'featured-album', 'albums'],
    queryFn: async () =>
      orpcClient ? orpcClient.modules.stream.albums() : [],
    enabled: orpcClient !== null,
    staleTime: 30_000,
  });

  const patch = (p: Partial<FeaturedAlbumConfig>) =>
    onChange({ ...config, ...p });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Label htmlFor="featured-album-pick">Album</Label>
        <Select
          value={config.albumId || undefined}
          onValueChange={(v) => patch({ albumId: v })}
        >
          <SelectTrigger id="featured-album-pick">
            <SelectValue placeholder="Pick an album" />
          </SelectTrigger>
          <SelectContent>
            {albums.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="featured-album-layout">Layout</Label>
        <Select
          value={config.layout}
          onValueChange={(v) =>
            patch({ layout: v as FeaturedAlbumConfig['layout'] })
          }
        >
          <SelectTrigger id="featured-album-layout">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="hero">Hero (full-bleed cover)</SelectItem>
            <SelectItem value="card">Card (side-by-side)</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={config.showTracklist}
          onCheckedChange={(v) => patch({ showTracklist: v === true })}
        />
        Show tracklist
      </label>
    </div>
  );
}
