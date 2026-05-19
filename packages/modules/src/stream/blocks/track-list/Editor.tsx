'use client';

import type { BlockEditorProps } from '@modules-fm/module-kit';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@modules-fm/ui/components/select';

import type { TrackListConfig } from './schema';

export function TrackListEditor({
  config,
  onChange,
}: BlockEditorProps<TrackListConfig>) {
  const patch = (p: Partial<TrackListConfig>) => onChange({ ...config, ...p });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Label htmlFor="track-list-heading">Heading</Label>
        <Input
          id="track-list-heading"
          value={config.heading}
          onChange={(e) => patch({ heading: e.target.value })}
          placeholder="Tracks"
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="track-list-media">Media style</Label>
        <Select
          value={config.media}
          onValueChange={(v) => patch({ media: v as TrackListConfig['media'] })}
        >
          <SelectTrigger id="track-list-media">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="cover">Cover</SelectItem>
            <SelectItem value="index">Index number</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="text-muted-foreground text-xs">
        Track picker (multi-select with drag-reorder) ships with the
        dashboard manager (slice H). For now, dropping this block
        renders an empty list — populate by clicking through to
        <code className="font-mono">/dashboard/modules/stream</code>.
      </div>
    </div>
  );
}
