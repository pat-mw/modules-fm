'use client';

import type { BlockEditorProps } from '@modules-fm/module-kit';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';

import type { UpcomingShowsConfig } from './schema';

/**
 * Editor for the `upcoming-shows` block. Pure controlled-value
 * pattern (mirrors the hero block) — heading text + limit number.
 *
 * No oRPC dependency; the Render side fetches the data at render
 * time. The Editor only configures presentation (heading, limit).
 */
export function UpcomingShowsEditor({
  config,
  onChange,
}: BlockEditorProps<UpcomingShowsConfig>) {
  const patch = (next: Partial<UpcomingShowsConfig>) =>
    onChange({ ...config, ...next });

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="upcoming-shows-heading">Heading</Label>
        <Input
          id="upcoming-shows-heading"
          value={config.heading}
          onChange={(e) => patch({ heading: e.target.value })}
          placeholder="Upcoming shows"
          maxLength={120}
        />
        <p className="text-muted-foreground text-xs">
          Leave blank to hide the heading.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="upcoming-shows-limit">Number to show</Label>
        <Input
          id="upcoming-shows-limit"
          type="number"
          min={1}
          max={20}
          value={config.limit}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n) && n >= 1 && n <= 20) {
              patch({ limit: n });
            }
          }}
        />
        <p className="text-muted-foreground text-xs">1–20 shows.</p>
      </div>
    </div>
  );
}
