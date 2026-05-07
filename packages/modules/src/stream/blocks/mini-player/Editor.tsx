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
import type { MiniPlayerBlockConfig } from './schema';

// Module-authenticated tier — see `streamRouter` for the two-tier
// read model.
type StreamClient = RouterClient<{
  modules: {
    stream: { albums: typeof streamRouter.albums };
  };
}>;

export function MiniPlayerBlockEditor({
  config,
  onChange,
}: BlockEditorProps<MiniPlayerBlockConfig>) {
  const orpcClient = useModuleOrpc() as StreamClient | null;
  const { data: albums = [] } = useQuery({
    queryKey: ['stream', 'mini-player-block', 'albums'],
    queryFn: async () =>
      orpcClient ? orpcClient.modules.stream.albums() : [],
    enabled: orpcClient !== null,
    staleTime: 30_000,
  });

  const patch = (p: Partial<MiniPlayerBlockConfig>) =>
    onChange({ ...config, ...p });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Label htmlFor="mini-player-album">Source album</Label>
        <Select
          value={
            config.source.kind === 'album' ? config.source.albumId || undefined : undefined
          }
          onValueChange={(v) =>
            patch({ source: { kind: 'album', albumId: v } })
          }
        >
          <SelectTrigger id="mini-player-album">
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
        <p className="text-muted-foreground text-xs">
          Multi-track picker (the alternative `tracks` source) ships
          with the dashboard manager (slice H).
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor="mini-player-variant">Variant</Label>
          <Select
            value={config.variant}
            onValueChange={(v) =>
              patch({ variant: v as MiniPlayerBlockConfig['variant'] })
            }
          >
            <SelectTrigger id="mini-player-variant">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">Default</SelectItem>
              <SelectItem value="ghost">Ghost</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="mini-player-size">Size</Label>
          <Select
            value={config.size}
            onValueChange={(v) =>
              patch({ size: v as MiniPlayerBlockConfig['size'] })
            }
          >
            <SelectTrigger id="mini-player-size">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="sm">Small</SelectItem>
              <SelectItem value="default">Default</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={config.autoPlay}
          onCheckedChange={(v) => patch({ autoPlay: v === true })}
        />
        Start playback automatically
      </label>
    </div>
  );
}
