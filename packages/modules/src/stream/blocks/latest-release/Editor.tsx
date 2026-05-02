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

import type { LatestReleaseConfig } from './schema';

export function LatestReleaseEditor({
  config,
  onChange,
}: BlockEditorProps<LatestReleaseConfig>) {
  const patch = (p: Partial<LatestReleaseConfig>) =>
    onChange({ ...config, ...p });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Label htmlFor="latest-release-heading">Heading</Label>
        <Input
          id="latest-release-heading"
          value={config.heading}
          onChange={(e) => patch({ heading: e.target.value })}
          placeholder="Latest release"
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="latest-release-cta">Call to action</Label>
        <Select
          value={config.cta}
          onValueChange={(v) => patch({ cta: v as LatestReleaseConfig['cta'] })}
        >
          <SelectTrigger id="latest-release-cta">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="open">Open album</SelectItem>
            <SelectItem value="play">Play album</SelectItem>
            <SelectItem value="both">Both</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <p className="text-muted-foreground text-xs">
        Auto-resolves to your most recent published album.
      </p>
    </div>
  );
}
