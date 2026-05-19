'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@modules-fm/ui/components/button';
import { Checkbox } from '@modules-fm/ui/components/checkbox';
import { Input } from '@modules-fm/ui/components/input';
import { Label } from '@modules-fm/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@modules-fm/ui/components/select';

import { defaultSettings, type StreamSettings } from '../settings';

/**
 * Per-tenant settings for the `stream` module.
 *
 * Mirrors the `shows` settings pattern: a small form, "Save" button
 * dispatches `modules.stream.updateSettings`. For slice E the save
 * handler short-circuits to a toast — slice H wires the actual
 * upsert. Initial values come from the tenant's
 * `tenant_modules.settings` JSONB via `initialSettings` (typed
 * loose because the dashboard page passes it through unparsed).
 */
export function StreamSettingsPanel({
  initialSettings,
}: {
  initialSettings?: unknown;
}) {
  const seed: StreamSettings = (() => {
    const s = (initialSettings ?? {}) as Partial<StreamSettings>;
    return {
      defaultVisibility: s.defaultVisibility ?? defaultSettings.defaultVisibility,
      allowDownloads: s.allowDownloads ?? defaultSettings.allowDownloads,
      footerCredit: s.footerCredit,
      accentTint: s.accentTint ?? defaultSettings.accentTint,
    };
  })();

  const [draft, setDraft] = useState<StreamSettings>(seed);

  const onSave = () => {
    // Slice H: replace with `orpc.modules.stream.updateSettings.mutate(draft)`
    toast.info('Settings saved (mocked)');
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <div className="flex flex-col gap-1">
        <Label htmlFor="stream-visibility">Default visibility on upload</Label>
        <Select
          value={draft.defaultVisibility}
          onValueChange={(v) =>
            setDraft({
              ...draft,
              defaultVisibility: v as StreamSettings['defaultVisibility'],
            })
          }
        >
          <SelectTrigger id="stream-visibility">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="unlisted">Unlisted</SelectItem>
            <SelectItem value="public">Public</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={draft.allowDownloads}
          onCheckedChange={(v) =>
            setDraft({ ...draft, allowDownloads: v === true })
          }
        />
        Allow visitors to download original audio files
      </label>

      <label className="flex items-start gap-2 text-sm">
        <Checkbox
          className="mt-0.5"
          checked={draft.accentTint}
          onCheckedChange={(v) =>
            setDraft({ ...draft, accentTint: v === true })
          }
        />
        <span className="flex flex-col gap-0.5">
          <span>Accent-tint the music section</span>
          <span className="text-muted-foreground text-xs">
            Adds a per-album gradient + radial glow behind /music. Off by
            default — the section uses the plain tenant background.
          </span>
        </span>
      </label>

      <div className="flex flex-col gap-1">
        <Label htmlFor="stream-footer">Footer credit (optional)</Label>
        <Input
          id="stream-footer"
          value={draft.footerCredit ?? ''}
          onChange={(e) =>
            setDraft({
              ...draft,
              footerCredit: e.target.value || undefined,
            })
          }
          placeholder="© 2026 Artist Name. All rights reserved."
        />
      </div>

      <div className="flex justify-end">
        <Button type="submit">Save</Button>
      </div>
    </form>
  );
}
