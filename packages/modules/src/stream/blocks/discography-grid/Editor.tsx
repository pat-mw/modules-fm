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

import type { DiscographyGridConfig } from './schema';

export function DiscographyGridEditor({
  config,
  onChange,
}: BlockEditorProps<DiscographyGridConfig>) {
  const patch = (p: Partial<DiscographyGridConfig>) =>
    onChange({ ...config, ...p });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Label htmlFor="discography-heading">Heading</Label>
        <Input
          id="discography-heading"
          value={config.heading}
          onChange={(e) => patch({ heading: e.target.value })}
          placeholder="Discography"
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="discography-columns">Columns</Label>
        <Select
          value={String(config.columns)}
          onValueChange={(v) =>
            patch({ columns: Number(v) as DiscographyGridConfig['columns'] })
          }
        >
          <SelectTrigger id="discography-columns">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="2">2</SelectItem>
            <SelectItem value="3">3</SelectItem>
            <SelectItem value="4">4</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="discography-sort">Sort</Label>
        <Select
          value={config.sort}
          onValueChange={(v) =>
            patch({ sort: v as DiscographyGridConfig['sort'] })
          }
        >
          <SelectTrigger id="discography-sort">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest first</SelectItem>
            <SelectItem value="oldest">Oldest first</SelectItem>
            <SelectItem value="manual">Manual order</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <p className="text-muted-foreground text-xs">
        Includes every published album. A "pick specific albums" picker
        ships with the dashboard manager (slice H).
      </p>
    </div>
  );
}
